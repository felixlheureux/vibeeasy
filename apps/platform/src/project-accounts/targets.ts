import type { QuotaPolicy } from "@vibeeasy/config";
import {
  formatProjectId,
  type ProjectAccountTarget,
  productionApplicationUrl,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import { userWorkerCandidateName } from "../deployments/publication.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "../projects/service.js";
import type {
  AccountProject,
  AccountSelection,
  AccountTargets,
} from "./service.js";

export interface AccountRuntime {
  working(
    project: AccountProject,
    signal: AbortSignal,
  ): Promise<AccountSelection>;
  live(
    project: AccountProject,
    candidate: string,
    origin: string,
  ): AccountSelection;
}
/** Short PostgreSQL scopes; no runtime/provider access inside a DB transaction. */
export class AuthorizedAccountTargets implements AccountTargets {
  constructor(
    private readonly withDatabase: DatabaseScope,
    private readonly policy: QuotaPolicy["projects"],
    private readonly runtime: AccountRuntime,
    private readonly production: {
      accountId: string;
      namespace: string;
      appsDomain: string;
    },
  ) {}
  authorize(principal: Principal, publicId: string): Promise<AccountProject> {
    return this.withDatabase((db) =>
      db.transaction(
        async (tx) => {
          const project = await new ProjectsService(
            tx,
            this.policy,
          ).getAuthorizedActiveProject(principal, publicId);
          const [row] = await tx
            .select({ accountsEnabled: schema.projects.accountsEnabled })
            .from(schema.projects)
            .where(eq(schema.projects.id, project.id));
          return {
            id: project.id,
            accountsEnabled: row?.accountsEnabled === true,
            databaseEnabled: project.databaseEnabled,
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      ),
    );
  }
  async select(
    project: AccountProject,
    target: ProjectAccountTarget,
    signal: AbortSignal,
  ): Promise<AccountSelection> {
    signal.throwIfAborted();
    if (target === "working") return this.runtime.working(project, signal);
    const selected = await this.withDatabase((db) =>
      db.transaction(
        async (tx) => {
          const [row] = await tx
            .select({
              project: schema.projects,
              deployment: schema.deployments,
              candidate: schema.deploymentCandidates,
              artifact: {
                projectId: schema.deploymentBuildArtifacts.projectId,
                fingerprint: schema.deploymentBuildArtifacts.fingerprint,
              },
              database: schema.productionDatabases,
              checkpoint: schema.developmentCheckpoints,
            })
            .from(schema.projects)
            .leftJoin(
              schema.deployments,
              and(
                eq(schema.deployments.id, schema.projects.activeDeploymentId),
                eq(schema.deployments.projectId, schema.projects.id),
              ),
            )
            .leftJoin(
              schema.deploymentCandidates,
              and(
                eq(
                  schema.deploymentCandidates.deploymentId,
                  schema.deployments.id,
                ),
                eq(schema.deploymentCandidates.projectId, schema.projects.id),
              ),
            )
            .leftJoin(
              schema.deploymentBuildArtifacts,
              eq(
                schema.deploymentBuildArtifacts.deploymentId,
                schema.deployments.id,
              ),
            )
            .leftJoin(
              schema.productionDatabases,
              eq(schema.productionDatabases.projectId, schema.projects.id),
            )
            .leftJoin(
              schema.developmentCheckpoints,
              eq(
                schema.developmentCheckpoints.id,
                schema.deployments.sourceCheckpointId,
              ),
            )
            .where(eq(schema.projects.id, project.id));
          if (!row || row.project.archivedAt || !row.project.accountsEnabled)
            return { reason: "target_mismatch" as const };
          if (!row.project.activeDeploymentId)
            return { reason: "not_released" as const };
          if (
            row.deployment?.status !== "succeeded" ||
            !row.candidate?.readyAt ||
            !row.candidate.providerTag ||
            !row.candidate.providerEtag ||
            !row.artifact
          )
            return { reason: "not_ready" as const };
          if (!row.checkpoint?.snapshotId || !row.candidate.databaseId)
            return { reason: "database_absent" as const };
          const expected = userWorkerCandidateName(
            project.id,
            row.deployment.id,
          );
          if (
            row.candidate.scriptName !== expected ||
            row.deployment.workerName !== expected ||
            row.candidate.accountId !== this.production.accountId ||
            row.candidate.namespace !== this.production.namespace ||
            row.candidate.artifactFingerprint !== row.artifact.fingerprint ||
            row.artifact.projectId !== project.id ||
            row.checkpoint.projectId !== project.id ||
            row.checkpoint.status !== "ready" ||
            !row.database?.readyAt ||
            row.database.accountId !== this.production.accountId ||
            row.candidate.databaseId !== row.database.providerId
          )
            return { reason: "target_mismatch" as const };
          return {
            candidate: expected,
            origin: productionApplicationUrl(
              formatProjectId(project.id),
              this.production.appsDomain,
            ),
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      ),
    );
    signal.throwIfAborted();
    return selected.reason !== undefined
      ? { reason: selected.reason }
      : this.runtime.live(project, selected.candidate, selected.origin);
  }
}
