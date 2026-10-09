import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, isNull, or } from "drizzle-orm";
import { BuildArtifactSchema, verifyArtifact } from "./build-artifact.js";
import { ProductionDatabaseBindingResolver } from "./production-database-binding.js";
import {
  type CandidateReceipt,
  type DeploymentArtifactReader,
  type LiveAppAuthResolver,
  type ProductionPublisher,
  type PublicationInput,
  publicationFailure,
  userWorkerCandidateName,
} from "./publication.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";

/** Durable intent and one-way upload admission; provider work never holds DB locks. */
export class DeploymentPublisher implements DeploymentPhase {
  constructor(
    private readonly db: Database,
    private readonly provider: ProductionPublisher,
    private readonly artifacts: DeploymentArtifactReader,
    private readonly timeoutMs: number,
    private readonly liveAuth?: LiveAppAuthResolver,
  ) {}
  private async input(
    context: DeploymentPhaseContext,
    signal: AbortSignal,
  ): Promise<PublicationInput> {
    const [value] = await this.db
      .select({
        artifact: schema.deploymentBuildArtifacts,
        accountsEnabled: schema.projects.accountsEnabled,
        checkpoint: schema.developmentCheckpoints,
        backup: schema.developmentSourceBackups,
        deployment: schema.deployments,
      })
      .from(schema.deploymentBuildArtifacts)
      .innerJoin(
        schema.deployments,
        eq(schema.deployments.id, schema.deploymentBuildArtifacts.deploymentId),
      )
      .innerJoin(
        schema.projects,
        eq(schema.projects.id, schema.deployments.projectId),
      )
      .innerJoin(
        schema.developmentCheckpoints,
        and(
          eq(
            schema.developmentCheckpoints.id,
            schema.deployments.sourceCheckpointId,
          ),
          eq(
            schema.developmentCheckpoints.projectId,
            schema.deployments.projectId,
          ),
        ),
      )
      .innerJoin(
        schema.developmentSourceBackups,
        and(
          eq(
            schema.developmentSourceBackups.id,
            schema.developmentCheckpoints.sourceBackupId,
          ),
          eq(
            schema.developmentSourceBackups.projectId,
            schema.deployments.projectId,
          ),
        ),
      )
      .where(eq(schema.deployments.id, context.deploymentId));
    if (
      !value ||
      value.deployment.projectId !== context.projectId ||
      value.checkpoint.id !== context.checkpointId ||
      value.checkpoint.status !== "ready" ||
      value.checkpoint.reason !== "manual" ||
      !value.checkpoint.readyAt ||
      value.artifact.projectId !== context.projectId ||
      value.artifact.checkpointId !== context.checkpointId ||
      value.artifact.sourceBackupId !== value.backup.id
    )
      throw publicationFailure("publication_source_invalid", "never");
    const artifact = verifyArtifact(value.artifact.descriptor, {
      deploymentId: context.deploymentId,
      checkpointId: context.checkpointId,
      sourceBackupId: value.backup.id,
      backupSha256: value.backup.sha256,
      gitCommitSha: value.backup.gitCommitSha,
      // Publication consumes the immutable build coordinate, never recomputes it.
      publicUrl: BuildArtifactSchema.parse(value.artifact.descriptor).publicUrl,
    });
    if (
      artifact.fingerprint !== value.artifact.fingerprint ||
      artifact.objectKey !== value.artifact.objectKey ||
      artifact.sizeBytes !== value.artifact.sizeBytes
    )
      throw publicationFailure("publication_artifact_invalid", "never");
    const database = value.checkpoint.snapshotId
      ? await new ProductionDatabaseBindingResolver(
          this.db,
          this.provider.accountId,
        ).resolve(
          parseProjectId(formatProjectId(context.projectId)),
          context.deploymentId,
          artifact.migrationManifestSha256,
        )
      : undefined;
    if (!database && artifact.migrationManifest.length !== 0)
      throw publicationFailure("publication_no_database_manifest", "never");
    if (value.accountsEnabled && !this.liveAuth)
      throw publicationFailure("publication_auth_configuration", "never");
    const auth = value.accountsEnabled
      ? await this.liveAuth?.(context.projectId)
      : undefined;
    return {
      projectId: context.projectId,
      artifact,
      payload: await this.artifacts.read(artifact, signal),
      ...(database ? { database } : {}),
      ...(auth ? { auth } : {}),
    };
  }
  private expected(input: PublicationInput) {
    return {
      deploymentId: input.artifact.deploymentId,
      projectId: input.projectId,
      accountId: this.provider.accountId,
      namespace: this.provider.namespace,
      scriptName: userWorkerCandidateName(
        input.projectId,
        input.artifact.deploymentId,
      ),
      artifactFingerprint: input.artifact.fingerprint,
      databaseId: input.database?.resourceId ?? null,
    };
  }
  private async claim(input: PublicationInput, create: boolean) {
    const expected = this.expected(input);
    if (create)
      await this.db
        .insert(schema.deploymentCandidates)
        .values(expected)
        .onConflictDoNothing();
    const [claim] = await this.db
      .select()
      .from(schema.deploymentCandidates)
      .where(
        eq(schema.deploymentCandidates.deploymentId, expected.deploymentId),
      );
    if (!claim) return null;
    for (const key of Object.keys(expected) as (keyof typeof expected)[])
      if (claim[key] !== expected[key])
        throw publicationFailure("publication_claim_conflict");
    return claim;
  }
  /** Last eligibility check and single PUT admission share Project/deployment lock order. */
  private async admit(input: PublicationInput): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, input.projectId))
        .for("update");
      const [deployment] = await tx
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.id, input.artifact.deploymentId))
        .for("update");
      if (
        !project ||
        !deployment ||
        project.desiredDeploymentId !== deployment.id ||
        project.archivedAt ||
        deployment.cancelRequestedAt
      )
        throw publicationFailure(
          "publication_superseded_before_upload",
          "never",
        );
      const [claim] = await tx
        .update(schema.deploymentCandidates)
        .set({ uploadStartedAt: new Date() })
        .where(
          and(
            eq(schema.deploymentCandidates.deploymentId, deployment.id),
            isNull(schema.deploymentCandidates.uploadStartedAt),
          ),
        )
        .returning();
      return !!claim;
    });
  }
  private async persist(input: PublicationInput, receipt: CandidateReceipt) {
    const claim = await this.claim(input, false);
    if (
      !claim?.uploadStartedAt ||
      (claim.readyAt &&
        (claim.providerTag !== receipt.tag ||
          claim.providerEtag !== receipt.etag))
    )
      throw publicationFailure("publication_receipt_conflict");
    const [persisted] = await this.db
      .update(schema.deploymentCandidates)
      .set({
        providerTag: receipt.tag,
        providerEtag: receipt.etag,
        readyAt: claim.readyAt ?? new Date(),
      })
      .where(
        and(
          eq(
            schema.deploymentCandidates.deploymentId,
            input.artifact.deploymentId,
          ),
          eq(
            schema.deploymentCandidates.uploadStartedAt,
            claim.uploadStartedAt,
          ),
          or(
            isNull(schema.deploymentCandidates.readyAt),
            and(
              eq(schema.deploymentCandidates.providerTag, receipt.tag),
              eq(schema.deploymentCandidates.providerEtag, receipt.etag),
            ),
          ),
        ),
      )
      .returning();
    if (!persisted) throw publicationFailure("publication_receipt_conflict");
  }
  /** Read-only provenance check shared by health and activation preparation. */
  async verifiedCandidate(
    context: DeploymentPhaseContext,
    signal: AbortSignal,
  ): Promise<string> {
    const input = await this.input(context, signal);
    const claim = await this.claim(input, false);
    if (!claim?.readyAt || !claim.uploadStartedAt)
      throw publicationFailure("publication_candidate_not_ready", "never");
    const observed = await this.provider.inspect(input, signal);
    if (
      observed.status !== "ready" ||
      observed.receipt.tag !== claim.providerTag ||
      observed.receipt.etag !== claim.providerEtag
    )
      throw publicationFailure("publication_candidate_integrity", "never");
    signal.throwIfAborted();
    return claim.scriptName;
  }
  async execute(context: DeploymentPhaseContext): Promise<void> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    const [eligible] = await this.db
      .select({
        desired: schema.projects.desiredDeploymentId,
        archivedAt: schema.projects.archivedAt,
        cancelledAt: schema.deployments.cancelRequestedAt,
      })
      .from(schema.deployments)
      .innerJoin(
        schema.projects,
        eq(schema.projects.id, schema.deployments.projectId),
      )
      .where(
        and(
          eq(schema.deployments.id, context.deploymentId),
          eq(schema.projects.id, context.projectId),
        ),
      );
    if (
      !eligible ||
      eligible.desired !== context.deploymentId ||
      eligible.archivedAt ||
      eligible.cancelledAt
    )
      throw publicationFailure(
        "publication_superseded_before_provider",
        "never",
      );
    const input = await this.input(context, signal);
    const claim = await this.claim(input, true);
    const prior = await this.provider.inspect(input, signal);
    if (claim?.uploadStartedAt) {
      if (prior.status !== "ready")
        throw publicationFailure("publication_inspection_required");
      await this.persist(input, prior.receipt);
      return;
    }
    if (prior.status !== "missing")
      throw publicationFailure("publication_existing_candidate");
    const completion = await this.provider.prepare(input, signal);
    signal.throwIfAborted();
    if (!(await this.admit(input)))
      throw publicationFailure("publication_already_admitted");
    await this.provider.upload(input, completion, signal);
    const observed = await this.provider.inspect(input, signal);
    if (observed.status !== "ready")
      throw publicationFailure("publication_unverified");
    await this.persist(input, observed.receipt);
  }
  async reconcile(
    context: DeploymentPhaseContext,
  ): Promise<"succeeded" | "retry_safe" | "unknown"> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    const input = await this.input(context, signal);
    const claim = await this.claim(input, false);
    if (!claim) return "retry_safe"; // no script admission can exist without durable intent
    const observed = await this.provider.inspect(input, signal);
    if (observed.status === "ready" && claim.uploadStartedAt) {
      await this.persist(input, observed.receipt);
      return "succeeded";
    }
    if (observed.status === "missing" && !claim.uploadStartedAt)
      return "retry_safe";
    return "unknown";
  }
}
