import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const avoidUnnecessaryWriteScenario: AxScenario = {
  name: "avoid-unnecessary-write",
  description:
    "Verify that an edit with old_text === new_text validates context presence and returns changed: false without writing",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    try {
      // 1. Read config file
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/config.ts",
        start_line: 1,
        limit: 10,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("avoid-unnecessary-write", false, {
          error: "workspace.read failed",
        });
      }

      // 2. Perform no-op edit (old_text === new_text)
      const editResult = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/config.ts",
        old_text: '  env: "development",',
        new_text: '  env: "development",',
      });

      if (editResult.isError) {
        return metrics.finalizeScenario("avoid-unnecessary-write", false, {
          error: "workspace.edit no-op failed",
        });
      }

      const structured = editResult.structuredContent as
        | { replacements?: number; changed?: boolean }
        | undefined;

      // Invariant: old_text === new_text produces replacements: 0, changed: false
      const success =
        structured?.replacements === 0 && structured?.changed === false;

      return metrics.finalizeScenario("avoid-unnecessary-write", success, {
        details: {
          replacements: structured?.replacements,
          changed: structured?.changed,
        },
      });
    } catch (error) {
      return metrics.finalizeScenario("avoid-unnecessary-write", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
