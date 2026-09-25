import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const staleEditRecoveryScenario: AxScenario = {
  name: "stale-edit-recovery",
  description:
    "Attempt an edit with stale context, receive conflict error, inspect current file state, and recover",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Attempt edit with stale expectation
      const staleEdit = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/index.ts",
        old_text: "const sum = a + b;",
        new_text: "const sum = add(Number(a), Number(b));",
      });

      // Must fail with conflict
      if (!staleEdit.isError) {
        return metrics.finalizeScenario("stale-edit-recovery", false, {
          error: "Stale edit did not fail as expected",
        });
      }

      // 2. Follow inspect_first retry guidance: read current source
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 20,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("stale-edit-recovery", false, {
          error: "Inspection workspace.read failed",
        });
      }

      // 3. Retry with verified current context
      const retryEdit = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/index.ts",
        old_text: "const sum = add(a, b);",
        new_text: "const sum = add(Number(a), Number(b));",
      });

      if (retryEdit.isError) {
        return metrics.finalizeScenario("stale-edit-recovery", false, {
          error: "Retry edit failed after inspection",
        });
      }

      const structured = retryEdit.structuredContent as
        | { replacements?: number; changed?: boolean }
        | undefined;

      const success =
        structured?.replacements === 1 &&
        structured?.changed === true &&
        runtime.getFile("src/index.ts").includes("Number(a), Number(b)");

      return metrics.finalizeScenario("stale-edit-recovery", success, {
        details: { recovered: true, replacements: structured?.replacements },
      });
    } catch (error) {
      return metrics.finalizeScenario("stale-edit-recovery", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
