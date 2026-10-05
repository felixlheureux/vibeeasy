import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
  type WorkflowStepConfig,
} from "cloudflare:workers";
import { createDb, type Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import {
  type WorkflowOperation,
  WorkflowOperationSchema,
  workflowInstanceId,
} from "../workflows/control.js";
import { type DeploymentPhases, DeploymentService } from "./service.js";
import { runDeploymentWorkflow } from "./workflow-runner.js";

export class DeploymentWorkflow extends WorkflowEntrypoint<
  Env,
  WorkflowOperation
> {
  protected phases(_db: Database, _deploymentId: string): DeploymentPhases {
    // Concrete phases are deliberately unavailable until their owning tasks land.
    return {};
  }
  protected stepConfig(): WorkflowStepConfig {
    return {
      retries: { limit: 0, delay: "1 second" },
      timeout: getRuntimeConfig(this.env).deployments.deploymentTimeoutMs,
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
