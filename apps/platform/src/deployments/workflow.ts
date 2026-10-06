import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
  type WorkflowStepConfig,
} from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { createDb, type Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import {
  type WorkflowOperation,
  WorkflowOperationSchema,
  workflowInstanceId,
} from "../workflows/control.js";
import { createDeploymentBuilder } from "./build-composition.js";
import { productionHealthAndActivation } from "./health-composition.js";
import { createProductionDatabaseService } from "./production-database-composition.js";
import { createProductionMigrationService } from "./production-migrations-composition.js";
import {
  productionDatabasePhase,
  productionMigrationPhase,
} from "./production-phases.js";
import { productionPublishPhase } from "./publish-composition.js";
import { type DeploymentPhases, DeploymentService } from "./service.js";
import { runDeploymentWorkflow } from "./workflow-runner.js";

export class DeploymentWorkflow extends WorkflowEntrypoint<
  Env,
  WorkflowOperation
> {
  protected phases(db: Database, deploymentId: string): DeploymentPhases {
    return {
      build: createDeploymentBuilder(db, this.env, deploymentId),
      database: productionDatabasePhase(db, () =>
        createProductionDatabaseService(db, this.env),
      ),
      migrate: productionMigrationPhase(db, deploymentId, () =>
        createProductionMigrationService(db, this.env, deploymentId),
      ),
      publish: productionPublishPhase(db, this.env),
      ...productionHealthAndActivation(db, this.env),
    };
  }
  protected stepConfig(): WorkflowStepConfig {
    return {
      retries: { limit: 0, delay: "1 second" },
      timeout: getRuntimeConfig(this.env).deployments.deploymentTimeoutMs,
    };
  }
  protected admissionConfig(): WorkflowStepConfig {
    const runtime = getRuntimeConfig(this.env).deployments;
    return {
      retries: {
        limit: runtime.admissionRetryLimit,
        delay: runtime.admissionRetryDelayMs,
        backoff: "constant",
      },
      timeout: runtime.deploymentTimeoutMs,
    };
  }
  async run(event: WorkflowEvent<WorkflowOperation>, step: WorkflowStep) {
    const operation = WorkflowOperationSchema.safeParse(event.payload);
    if (
      !operation.success ||
      event.instanceId !==
        workflowInstanceId("deployment", operation.data.operationId)
    )
      throw new Error("workflow_operation_identity_invalid");
    const admission = await step.do(
      "admission",
      this.admissionConfig(),
      async () => {
        if (!this.env.HYPERDRIVE?.connectionString)
          throw new NonRetryableError("deployment_database_unavailable");
        const db = createDb(this.env);
        let result: "ready" | "queued" | "stopped";
        try {
          result = await new DeploymentService(db, {}).admit(
            operation.data.operationId,
          );
        } catch {
          throw new NonRetryableError(
            "deployment_admission_inspection_required",
          );
        } finally {
          await db.$client.end();
        }
        // Retry only known contention, never a failed/unknown mutation.
        if (result === "queued") throw new Error("deployment_project_busy");
        return result;
      },
    );
    if (admission === "stopped") return { status: "stopped" };
    return runDeploymentWorkflow(
      step,
      async (key) => {
        if (!this.env.HYPERDRIVE?.connectionString)
          throw new Error("deployment_database_unavailable");
        const db = createDb(this.env);
        try {
          return await new DeploymentService(
            db,
            this.phases(db, operation.data.operationId),
          ).runPhase(operation.data.operationId, key);
        } finally {
          await db.$client.end();
        }
      },
      this.stepConfig(),
    );
  }
}
