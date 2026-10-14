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
  capture?: (cause: unknown, key: DeploymentStepKey) => void,
): Promise<{ status: "succeeded" | "stopped" }> {
  for (const key of deploymentStepKeys) {
    const result = await step.do(key, config, async () => {
      let result: DeploymentStepResult;
      try {
        result = await runPhase(key);
      } catch (cause) {
        // The owning invocation captures before Workflow reconstruction loses source evidence.
        try {
          capture?.(cause, key);
        } catch {
          /* Diagnostics cannot authorize retry. */
        }
        const terminal = new NonRetryableError(
          "deployment_step_inspection_required",
        );
        terminal.cause = cause;
        throw terminal;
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
