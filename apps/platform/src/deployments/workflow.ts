import { WorkflowEntrypoint, type WorkflowEvent } from "cloudflare:workers";
import type { Env } from "../env.js";
import {
  type WorkflowOperation,
  WorkflowOperationSchema,
  workflowInstanceId,
} from "../workflows/control.js";

/** Reserved domain entrypoint. Task 92 supplies phases; checkpoint intent owns the post-commit start path. */
export class DeploymentWorkflow extends WorkflowEntrypoint<
  Env,
  WorkflowOperation
> {
  async run(event: WorkflowEvent<WorkflowOperation>): Promise<never> {
    const operation = WorkflowOperationSchema.safeParse(event.payload);
    if (
      !operation.success ||
      event.instanceId !==
        workflowInstanceId("deployment", operation.data.operationId)
    )
      throw new Error("workflow_operation_identity_invalid");
    // Outside step.do: there is no retryable domain callback to execute yet.
    throw new Error("deployment_workflow_phases_not_implemented");
  }
}
