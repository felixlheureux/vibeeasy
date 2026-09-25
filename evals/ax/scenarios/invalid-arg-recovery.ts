import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const invalidArgRecoveryScenario: AxScenario = {
  name: "invalid-arg-recovery",
  description:
    "Attempt a tool call with missing required arguments, receive validation error, repair arguments, and succeed",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    try {
      // 1. Call workspace.read with missing required 'path'
      const invalidCall = await agent.callTool("workspace.read", {
        project_id: projectId,
        // Missing 'path'
        start_line: 1,
      });

      // Must fail validation
      if (!invalidCall.isError) {
        return metrics.finalizeScenario("invalid-arg-recovery", false, {
          error: "Invalid argument call did not fail as expected",
        });
      }

      // 2. Repair arguments and retry with valid payload
      const validCall = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 10,
      });

      if (validCall.isError) {
        return metrics.finalizeScenario("invalid-arg-recovery", false, {
          error: "Repaired tool call failed",
        });
      }

      const structured = validCall.structuredContent as
        | { path?: string; content?: string }
        | undefined;

      const success = structured?.path === "src/index.ts";

      return metrics.finalizeScenario("invalid-arg-recovery", success, {
        details: { recovered: true },
      });
    } catch (error) {
      return metrics.finalizeScenario("invalid-arg-recovery", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
