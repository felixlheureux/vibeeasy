import type { Database } from "@vibeeasy/db";
import type { Env } from "../env.js";
import { createDeploymentBuilder } from "./build-composition.js";
import { productionHealthAndActivation } from "./health-composition.js";
import { createProductionDatabaseService } from "./production-database-composition.js";
import { createProductionMigrationService } from "./production-migrations-composition.js";
import {
  productionDatabasePhase,
  productionMigrationPhase,
} from "./production-phases.js";
import { productionPublishPhase } from "./publish-composition.js";
import type { DeploymentPhases } from "./service.js";

/** Workflow execution and authorized control inspection reuse the same phase owners. */
export function createDeploymentPhases(
  db: Database,
  env: Env,
  deploymentId: string,
): DeploymentPhases {
  return {
    build: {
      execute: (context) =>
        createDeploymentBuilder(db, env, deploymentId).execute(context),
      reconcile: (context) =>
        createDeploymentBuilder(db, env, deploymentId).reconcile(context),
    },
    database: productionDatabasePhase(db, () =>
      createProductionDatabaseService(db, env),
    ),
    migrate: productionMigrationPhase(db, deploymentId, () =>
      createProductionMigrationService(db, env, deploymentId),
    ),
    publish: productionPublishPhase(db, env),
    ...productionHealthAndActivation(db, env),
  };
}
