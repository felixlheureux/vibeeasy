import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const editExecTestScenario: AxScenario = {
  name: "edit-exec-test",
  description:
    "Modify source code with workspace.edit and verify tests pass with workspace.exec",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Read target file
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/math.ts",
        start_line: 1,
        limit: 15,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("edit-exec-test", false, {
          error: "workspace.read failed",
        });
      }

      // 2. Apply focused edit
      const editResult = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/math.ts",
        old_text:
          "export function multiply(a: number, b: number): number {\n  return a * b;\n}",
        new_text:
          "export function multiply(a: number, b: number): number {\n  // Optimized multiplication\n  return Math.imul ? Math.imul(a, b) : a * b;\n}",
      });

      if (editResult.isError) {
        return metrics.finalizeScenario("edit-exec-test", false, {
          error: "workspace.edit failed",
        });
      }

      // 3. Execute tests via workspace.exec
      const execResult = await agent.callTool("workspace.exec", {
        project_id: projectId,
        argv: ["npm", "test"],
      });

      if (execResult.isError) {
        return metrics.finalizeScenario("edit-exec-test", false, {
          error: "workspace.exec failed",
        });
      }

      const structured = execResult.structuredContent as
        | { exit_code?: number; stdout?: string }
        | undefined;

      const success =
        structured?.exit_code === 0 &&
        runtime.getFile("src/math.ts").includes("Math.imul");

      return metrics.finalizeScenario("edit-exec-test", success, {
        details: { exitCode: structured?.exit_code },
      });
    } catch (error) {
      return metrics.finalizeScenario("edit-exec-test", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
