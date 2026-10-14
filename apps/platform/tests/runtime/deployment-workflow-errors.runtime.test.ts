import type { WorkflowStep, WorkflowStepConfig } from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { expect, it, vi } from "vitest";
import { runDeploymentWorkflow } from "../../src/deployments/workflow-runner.js";

const config: WorkflowStepConfig = { retries: { limit: 0, delay: 1 } };
// This local callback driver proves the exact pre-serialization exception.
// Real Workflow retry/no-replay behavior is owned by the PostgreSQL/workerd integration fixture.
const callbacks = {
  do: async (
    _name: string,
    _config: WorkflowStepConfig,
    action: () => Promise<unknown>,
  ) => action(),
} as WorkflowStep;

it("retains the native NonRetryableError label and original phase cause before runtime reconstruction", async () => {
  const cause = new TypeError("distinct_phase_original", {
    cause: new Error("distinct_phase_nested"),
  });
  const capture = vi.fn();
  let terminal: unknown;
  try {
    await runDeploymentWorkflow(
      callbacks,
      async () => {
        throw cause;
      },
      config,
      capture,
    );
  } catch (error) {
    terminal = error;
  }
  expect(terminal).toBeInstanceOf(NonRetryableError);
  expect(terminal).toMatchObject({
    message: "deployment_step_inspection_required",
    cause,
  });
  expect(capture).toHaveBeenCalledExactlyOnceWith(cause, "build");
});

it("a rejecting diagnostic owner cannot change native terminal semantics or execute the phase suffix", async () => {
  const cause = new Error("distinct_unknown_phase");
  const run = vi.fn(async () => {
    throw cause;
  });
  await expect(
    runDeploymentWorkflow(callbacks, run, config, () => {
      throw new Error("distinct_sink_rejection");
    }),
  ).rejects.toMatchObject({
    message: "deployment_step_inspection_required",
    cause,
  });
  expect(run).toHaveBeenCalledExactlyOnceWith("build");
});
