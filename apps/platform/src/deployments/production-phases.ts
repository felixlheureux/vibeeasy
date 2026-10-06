import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import {
  type ProductionDatabaseService,
  productionDatabaseFailure,
} from "./production-database.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";

async function project(db: Database, context: DeploymentPhaseContext) {
  const [deployment] = await db
    .select()
    .from(schema.deployments)
    .where(eq(schema.deployments.id, context.deploymentId))
    .limit(1);
  if (
    !deployment ||
    deployment.projectId !== context.projectId ||
    deployment.sourceCheckpointId !== context.checkpointId
  )
    throw productionDatabaseFailure("deployment_identity_invalid");
  return parseProjectId(formatProjectId(deployment.projectId));
}

/** Small adapters; DeploymentService owns admission and phase settlement. */
export function productionDatabasePhase(
  db: Database,
  service: () => Pick<ProductionDatabaseService, "ensure" | "inspect">,
): DeploymentPhase {
  return {
    execute: async (context) => {
      const projectId = await project(db, context);
      await service().ensure(projectId);
    },
    reconcile: async (context) => {
      const projectId = await project(db, context);
      return service().inspect(projectId);
    },
  };
}

export function productionMigrationPhase(
  db: Database,
  deploymentId: string,
  service: () => {
    migrate(): Promise<unknown>;
    reconcile(): Promise<"succeeded" | "retry_safe" | "unknown">;
  },
): DeploymentPhase {
  const verify = async (context: DeploymentPhaseContext) => {
    if (context.deploymentId !== deploymentId)
      throw productionDatabaseFailure("deployment_identity_invalid");
    await project(db, context);
  };
  return {
    execute: async (context) => {
      await verify(context);
      await service().migrate();
    },
    reconcile: async (context) => {
      await verify(context);
      return service().reconcile();
    },
  };
}
