import {
  encodeId,
  newUuidV7,
  type WorkspaceCheckpointResult,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import type { WorkflowControl } from "../workflows/control.js";
import { publicDeploymentStatus } from "./public-status.js";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type CheckpointDeployment = WorkspaceCheckpointResult["deployment"];

/** Called only by checkpoint finalization with the Project row locked. No provider I/O. */
export async function declareCheckpointDeployment(
  tx: Transaction,
  projectId: string,
  checkpointId: string,
): Promise<void> {
  const [deployment] = await tx
    .insert(schema.deployments)
    .values({
      id: newUuidV7(),
      projectId,
      sourceCheckpointId: checkpointId,
    })
    .onConflictDoNothing({ target: schema.deployments.sourceCheckpointId })
    .returning();
  // Replay must never move desired truth back to an older release.
  if (!deployment) return;
  await tx.insert(schema.deploymentSteps).values(
    schema.deploymentStepKeys.map((key) => ({
      deploymentId: deployment.id,
      key,
    })),
  );
  await tx
    .update(schema.deployments)
    .set({ status: "superseded", finishedAt: new Date() })
    .where(
      and(
        eq(schema.deployments.projectId, projectId),
        ne(schema.deployments.id, deployment.id),
        eq(schema.deployments.status, "queued"),
        isNull(schema.deployments.startedAt),
      ),
    );
  await tx
    .update(schema.projects)
    .set({ desiredDeploymentId: deployment.id })
    .where(eq(schema.projects.id, projectId));
}

/** Domain eligibility is PostgreSQL truth; Workflow control/status cannot authorize release. */
export class DeploymentIntentService {
  constructor(
    private readonly database: Database | DatabaseScope,
    private readonly workflow?: Pick<WorkflowControl, "start">,
  ) {}

  private sql<T>(action: (db: Database) => Promise<T>): Promise<T> {
    return typeof this.database === "function"
      ? this.database(action)
      : action(this.database);
  }

  async inspectCheckpoint(
    projectId: string,
    checkpointId: string,
  ): Promise<CheckpointDeployment | undefined> {
    const [row] = await this.sql((db) =>
      db
        .select()
        .from(schema.deployments)
        .where(
          and(
            eq(schema.deployments.projectId, projectId),
            eq(schema.deployments.sourceCheckpointId, checkpointId),
          ),
        )
        .limit(1),
    );
    return row
      ? {
          deployment_id: `dep_${encodeId(row.id)}`,
          status: publicDeploymentStatus(row),
          handoff: row.workflowStartedAt ? "accepted" : "pending",
        }
      : undefined;
  }

  /** Post-commit delivery. An outage never invalidates the durable checkpoint/release. */
  async handoff(projectId: string, checkpointId: string): Promise<boolean> {
    const [eligible] = await this.sql((db) =>
      db
        .select({ deployment: schema.deployments })
        .from(schema.deployments)
        .innerJoin(
          schema.projects,
          and(
            eq(schema.projects.id, schema.deployments.projectId),
            eq(schema.projects.desiredDeploymentId, schema.deployments.id),
          ),
        )
        .innerJoin(
          schema.developmentCheckpoints,
          and(
            eq(
              schema.developmentCheckpoints.id,
              schema.deployments.sourceCheckpointId,
            ),
            eq(schema.developmentCheckpoints.projectId, projectId),
          ),
        )
        .where(
          and(
            eq(schema.deployments.projectId, projectId),
            eq(schema.deployments.sourceCheckpointId, checkpointId),
            eq(schema.deployments.status, "queued"),
            isNull(schema.deployments.startedAt),
            isNull(schema.deployments.workflowStartedAt),
            eq(schema.developmentCheckpoints.status, "ready"),
            eq(schema.developmentCheckpoints.reason, "manual"),
          ),
        )
        .limit(1),
    );
    if (!eligible || !this.workflow) return false;
    await this.workflow.start({
      operationId: eligible.deployment.id,
      version: 1,
    });
    // A concurrent supersession may have happened during create. Record execution evidence only.
    await this.sql((db) =>
      db
        .update(schema.deployments)
        .set({ workflowStartedAt: new Date() })
        .where(
          and(
            eq(schema.deployments.id, eligible.deployment.id),
            isNull(schema.deployments.workflowStartedAt),
          ),
        ),
    );
    return true;
  }
}
