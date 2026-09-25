import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const readEditScenario: AxScenario = {
  name: "read-edit",
  description: "Read a source file slice and apply a focused exact edit",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Read slice from src/math.ts
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/math.ts",
        start_line: 1,
        limit: 10,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("read-edit", false, {
          error: "Initial workspace.read failed",
        });
      }

      // 2. Perform focused edit
      const editResult = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/math.ts",
        old_text:
          "export function add(a: number, b: number): number {\n  return a + b;\n}",
        new_text:
          "export function add(a: number, b: number): number {\n  return Number(a) + Number(b);\n}",
      });

      if (editResult.isError) {
        return metrics.finalizeScenario("read-edit", false, {
          error: "workspace.edit failed",
        });
      }

      const structured = editResult.structuredContent as
        | { replacements?: number; changed?: boolean }
        | undefined;

      const success =
        structured?.replacements === 1 &&
        structured?.changed === true &&
        runtime.getFile("src/math.ts").includes("Number(a) + Number(b)");

      return metrics.finalizeScenario("read-edit", success, {
        details: { replacements: structured?.replacements },
      });
    } catch (error) {
      return metrics.finalizeScenario("read-edit", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
