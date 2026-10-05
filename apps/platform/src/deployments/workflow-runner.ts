import type { WorkflowStep, WorkflowStepConfig } from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import {
  type DeploymentStepKey,
  type DeploymentStepResult,
  deploymentStepKeys,
} from "./service.js";

/** Fixed semantic names. Provider phase tasks own future bounded retry budgets. */
export async function runDeploymentWorkflow(
  step: WorkflowStep,
  runPhase: (key: DeploymentStepKey) => Promise<DeploymentStepResult>,
  config: WorkflowStepConfig,
): Promise<{ status: "succeeded" | "stopped" }> {
  for (const key of deploymentStepKeys) {
    const result = await step.do(key, config, async () => {
      let result: DeploymentStepResult;
      try {
        result = await runPhase(key);
      } catch {
        throw new NonRetryableError("deployment_step_inspection_required");
      }
      if (result === "reconciling")
        throw new NonRetryableError("deployment_step_reconciling");
      if (result === "failed") throw new Error("deployment_step_failed");
      return { status: result };
    });
    if (result.status === "stopped") return { status: "stopped" };
  }
  return { status: "succeeded" };
}
