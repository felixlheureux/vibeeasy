import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const ambiguousEditRecoveryScenario: AxScenario = {
  name: "ambiguous-edit-recovery",
  description:
    "Attempt an edit with ambiguous context, receive conflict error, disambiguate with enclosing context, and recover",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Attempt edit with non-unique snippet
      const ambiguousEdit = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/service.ts",
        old_text: "return false;",
        new_text: "return false; // inactive",
      });

      // Must fail with ambiguity conflict
      if (!ambiguousEdit.isError) {
        return metrics.finalizeScenario("ambiguous-edit-recovery", false, {
          error: "Ambiguous edit did not fail as expected",
        });
      }

      // 2. Follow inspect_first retry guidance: read file to get enclosing context
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/service.ts",
        start_line: 1,
        limit: 20,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("ambiguous-edit-recovery", false, {
          error: "Inspection workspace.read failed",
        });
      }

      // 3. Disambiguate by providing unique enclosing context
      const disambiguatedEdit = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/service.ts",
        old_text: "if (!user.active) {\n    return false;\n  }",
        new_text: "if (!user.active) {\n    return false; // inactive\n  }",
      });

      if (disambiguatedEdit.isError) {
        return metrics.finalizeScenario("ambiguous-edit-recovery", false, {
          error: "Disambiguated edit failed",
        });
      }

      const structured = disambiguatedEdit.structuredContent as
        | { replacements?: number; changed?: boolean }
        | undefined;

      const success =
        structured?.replacements === 1 &&
        structured?.changed === true &&
        runtime.getFile("src/service.ts").includes("return false; // inactive");

      return metrics.finalizeScenario("ambiguous-edit-recovery", success, {
        details: { recovered: true, replacements: structured?.replacements },
      });
    } catch (error) {
      return metrics.finalizeScenario("ambiguous-edit-recovery", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
