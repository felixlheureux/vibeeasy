import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../development-source-backups/record.js";
import {
  type BuildArtifact,
  type BuildProvenance,
  buildFailure,
  verifyArtifact,
} from "./build-artifact.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";
export interface DeploymentBuildRuntime {
  build(
    identity: BuildProvenance,
    record: SourceBackupRecord,
    deadlineMs: number,
    databaseRequired?: boolean,
  ): Promise<BuildArtifact>;
  inspect(
    identity: BuildProvenance,
    deadlineMs: number,
  ): Promise<
    | { status: "ready"; artifact: BuildArtifact }
    | { status: "retry_safe" | "unknown"; failure?: Error }
  >;
}
/** Source selection and durable artifact truth belong to the deployment domain. */
export class DeploymentBuilder implements DeploymentPhase {
  constructor(
    private readonly db: Database,
    private readonly runtime: DeploymentBuildRuntime,
    private readonly timeoutMs: number,
    private readonly publicUrl: (projectId: string) => string,
  ) {}
  private async source(context: DeploymentPhaseContext) {
    const [value] = await this.db
      .select({
        deployment: schema.deployments,
        checkpoint: schema.developmentCheckpoints,
        backup: schema.developmentSourceBackups,
        project: schema.projects,
      })
      .from(schema.deployments)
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
      !value.checkpoint.readyAt ||
      value.checkpoint.reason !== "manual"
    )
      throw buildFailure("build_source_invalid");
    return {
      databaseRequired: value.checkpoint.snapshotId !== null,
      identity: {
        deploymentId: context.deploymentId,
        checkpointId: context.checkpointId,
        sourceBackupId: value.backup.id,
        backupSha256: value.backup.sha256,
        gitCommitSha: value.backup.gitCommitSha,
        publicUrl: this.publicUrl(value.deployment.projectId),
      },
      record: SourceBackupRecordSchema.parse({
        id: value.backup.providerBackupId,
        dir: value.backup.dir,
        size: value.backup.sizeBytes,
        sha256: value.backup.sha256,
        format: value.backup.format,
      }),
      eligible:
        value.project.desiredDeploymentId === context.deploymentId &&
        !value.project.archivedAt &&
        !value.deployment.cancelRequestedAt,
    };
  }
  private async persist(
    context: DeploymentPhaseContext,
    identity: BuildProvenance,
    input: BuildArtifact,
    databaseRequired: boolean,
  ) {
    const artifact = verifyArtifact(input, identity);
    if (!databaseRequired && artifact.migrationManifest.length !== 0)
      throw buildFailure("build_no_database_manifest");
    await this.db
      .insert(schema.deploymentBuildArtifacts)
      .values({
        deploymentId: context.deploymentId,
        projectId: context.projectId,
        checkpointId: context.checkpointId,
        sourceBackupId: identity.sourceBackupId,
        fingerprint: artifact.fingerprint,
        objectKey: artifact.objectKey,
        sizeBytes: artifact.sizeBytes,
        descriptor: artifact,
      })
      .onConflictDoNothing();
    const [stored] = await this.db
      .select()
      .from(schema.deploymentBuildArtifacts)
      .where(
        eq(schema.deploymentBuildArtifacts.deploymentId, context.deploymentId),
      );
    if (
      !stored ||
      stored.fingerprint !== artifact.fingerprint ||
      stored.objectKey !== artifact.objectKey
    )
      throw buildFailure("build_artifact_drift");
    verifyArtifact(stored.descriptor, identity);
  }
  async execute(context: DeploymentPhaseContext): Promise<void> {
    const deadlineMs = Date.now() + this.timeoutMs;
    const source = await this.source(context);
    if (!source.eligible) throw buildFailure("build_superseded_before_compute"); // Final locked gate records stopped truth.
    const artifact = await this.runtime.build(
      source.identity,
      source.record,
      deadlineMs,
      source.databaseRequired,
    );
    await this.persist(
      context,
      source.identity,
      artifact,
      source.databaseRequired,
    );
    // Final eligibility is checked by DeploymentService.settle under the Project lock.
    // Superseded builds retain exact artifact ownership but cannot reach later phases.
  }
  async reconcile(
    context: DeploymentPhaseContext,
  ): Promise<"succeeded" | "retry_safe" | "unknown"> {
    const source = await this.source(context);
    const observation = await this.runtime.inspect(
      source.identity,
      Date.now() + this.timeoutMs,
    );
    if (observation.status !== "ready") return observation.status;
    await this.persist(
      context,
      source.identity,
      observation.artifact,
      source.databaseRequired,
    );
    return "succeeded";
  }
}
