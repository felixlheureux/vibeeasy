import { type Database, schema } from "@vibeeasy/db";
import {
  encodeId,
  isSourceSha,
  newUuidV7,
  parseId,
  type SourceRevision,
} from "@vibeeasy/protocol";
import { and, eq } from "drizzle-orm";
import type { Actor, AppsService } from "../apps/service.js";
import { VibeEasyError } from "../errors.js";

/** Repository identity is trusted platform state and never part of SourceRevision. */
export interface DeploymentSource {
  revision: SourceRevision;
  repository: { fullName: string; providerRepositoryNumber: number };
}

/** A deployment build must fetch the exact SHA into clean, deployment-scoped compute. */
export interface DeploymentBuilder {
  build(source: DeploymentSource): Promise<unknown>;
}

/** Confirms the SHA exists in the managed production source before intent is stored. */
export interface ProductionSource {
  verify(
    repository: DeploymentSource["repository"],
    sha: string,
  ): Promise<void>;
}

export interface ProductionPublisher {
  stage(
    appId: string,
    artifact: unknown,
  ): Promise<{ workerName: string; url: string }>;
  verify(url: string): Promise<void>;
  activate(appId: string, workerName: string): Promise<void>;
}

function replayDeploymentId(response: unknown): string {
  if (
    !response ||
    typeof response !== "object" ||
    !("deploymentId" in response) ||
    typeof response.deploymentId !== "string"
  )
    throw new Error("Deployment idempotency record is invalid");
  return `dep_${encodeId(response.deploymentId)}`;
}

export class DeploymentService {
  constructor(
    private readonly db: Database,
    private readonly apps: AppsService,
    private readonly source: ProductionSource,
    private readonly builder: DeploymentBuilder,
    private readonly publisher: ProductionPublisher,
  ) {}

  /** Create durable intent from a caller-selected, exact production source revision. */
  async create(
    actor: Actor,
    revision: SourceRevision,
    idempotencyKey: string,
  ): Promise<string> {
    let appId: string;
    try {
      appId = parseId("app", revision.app_id);
    } catch {
      throw new VibeEasyError("request.invalid_id");
    }
    if (
      !isSourceSha(revision.source_sha) ||
      !idempotencyKey ||
      idempotencyKey.length > 255
    )
      throw new VibeEasyError("request.validation_failed");
    const app = await this.apps.get(actor, revision.app_id);
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        providerRepositoryNumber: schema.repositories.providerRepositoryNumber,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, appId))
      .limit(1);
    if (
      !repository?.providerRepositoryNumber ||
      !Number.isSafeInteger(repository.providerRepositoryNumber) ||
      repository.providerRepositoryNumber <= 0
    )
      throw new VibeEasyError("app.provisioning");
    const workspaceId = parseId("workspace", app.workspace_id);
    const scope = and(
      eq(schema.idempotencyKeys.workspaceId, workspaceId),
      eq(schema.idempotencyKeys.actorId, actor.userId),
      eq(schema.idempotencyKeys.operation, "deployments.create"),
      eq(schema.idempotencyKeys.key, idempotencyKey),
    );
    const requestHash = `${appId}:${revision.source_sha}`;
    const [prior] = await this.db
      .select()
      .from(schema.idempotencyKeys)
      .where(scope)
      .limit(1);
    if (prior) {
      if (prior.requestHash !== requestHash)
        throw new VibeEasyError("request.idempotency_conflict");
      return replayDeploymentId(prior.responseJson);
    }
    await this.source.verify(
      {
        fullName: repository.fullName,
        providerRepositoryNumber: repository.providerRepositoryNumber,
      },
      revision.source_sha,
    );
    return this.db.transaction(async (tx) => {
      const deploymentId = newUuidV7();
      const [claim] = await tx
        .insert(schema.idempotencyKeys)
        .values({
          id: newUuidV7(),
          workspaceId,
          actorId: actor.userId,
          operation: "deployments.create",
          key: idempotencyKey,
          requestHash,
          responseJson: { deploymentId },
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        })
        .onConflictDoNothing()
        .returning({ id: schema.idempotencyKeys.id });
      if (!claim) {
        const [prior] = await tx
          .select()
          .from(schema.idempotencyKeys)
          .where(scope)
          .limit(1);
        if (!prior) throw new Error("Idempotency claim disappeared");
        if (prior.requestHash !== requestHash)
          throw new VibeEasyError("request.idempotency_conflict");
        return replayDeploymentId(prior.responseJson);
      }
      await tx.insert(schema.deployments).values({
        id: deploymentId,
        appId,
        sourceSha: revision.source_sha,
      });
      return `dep_${encodeId(deploymentId)}`;
    });
  }

  /** Run a queued deployment. Provider steps happen outside database transactions. */
  async execute(deploymentPublicId: string): Promise<void> {
    const deploymentId = parseId("deployment", deploymentPublicId);
    const [deployment] = await this.db
      .update(schema.deployments)
      .set({ status: "building", startedAt: new Date() })
      .where(
        and(
          eq(schema.deployments.id, deploymentId),
          eq(schema.deployments.status, "queued"),
        ),
      )
      .returning();
    if (!deployment) throw new VibeEasyError("deployment.failed");
    let activationStarted = false;
    try {
      const [repository] = await this.db
        .select({
          fullName: schema.repositories.fullName,
          providerRepositoryNumber:
            schema.repositories.providerRepositoryNumber,
        })
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, deployment.appId))
        .limit(1);
      if (
        !repository?.providerRepositoryNumber ||
        !Number.isSafeInteger(repository.providerRepositoryNumber) ||
        repository.providerRepositoryNumber <= 0
      )
        throw new VibeEasyError("app.provisioning");
      const artifact = await this.builder.build({
        revision: {
          app_id: `app_${encodeId(deployment.appId)}`,
          source_sha: deployment.sourceSha,
        },
        repository: {
          fullName: repository.fullName,
          providerRepositoryNumber: repository.providerRepositoryNumber,
        },
      });
      await this.db
        .update(schema.deployments)
        .set({ status: "deploying" })
        .where(eq(schema.deployments.id, deploymentId));
      const published = await this.publisher.stage(deployment.appId, artifact);
      await this.publisher.verify(published.url);
      activationStarted = true;
      await this.publisher.activate(deployment.appId, published.workerName);
      await this.db.transaction(async (tx) => {
        await tx
          .update(schema.deployments)
          .set({
            status: "succeeded",
            workerName: published.workerName,
            url: published.url,
            finishedAt: new Date(),
          })
          .where(eq(schema.deployments.id, deploymentId));
        await tx
          .update(schema.apps)
          .set({ activeDeploymentId: deploymentId })
          .where(eq(schema.apps.id, deployment.appId));
      });
    } catch (error) {
      // Activation may have taken effect despite a timeout or database failure.
      // Leave the durable operation in deploying for provider reconciliation.
      if (activationStarted) throw error;
      await this.db
        .update(schema.deployments)
        .set({
          status: "failed",
          errorCode:
            error instanceof VibeEasyError ? error.code : "deployment.failed",
          finishedAt: new Date(),
        })
        .where(eq(schema.deployments.id, deploymentId));
      throw error;
    }
  }
}
