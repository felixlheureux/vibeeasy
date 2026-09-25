import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const twoRelatedEditsScenario: AxScenario = {
  name: "two-related-edits",
  description:
    "Perform coordinated refactoring across two related files (definition and callsite) and verify tests pass",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Read src/math.ts
      const readMath = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/math.ts",
        start_line: 1,
        limit: 10,
      });

      if (readMath.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.read on math.ts failed",
        });
      }

      // 2. Edit src/math.ts: rename add to addNumbers
      const editMath = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/math.ts",
        old_text:
          "export function add(a: number, b: number): number {\n  return a + b;\n}",
        new_text:
          "export function addNumbers(a: number, b: number): number {\n  return a + b;\n}",
      });

      if (editMath.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.edit on math.ts failed",
        });
      }

      // 3. Read src/index.ts
      const readIndex = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 15,
      });

      if (readIndex.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.read on index.ts failed",
        });
      }

      // 4. Edit src/index.ts: update import and callsite
      const editIndex = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/index.ts",
        old_text: 'import { add, multiply } from "./math.js";',
        new_text: 'import { addNumbers, multiply } from "./math.js";',
      });

      if (editIndex.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.edit on index.ts import failed",
        });
      }

      const editCallsite = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/index.ts",
        old_text: "const sum = add(a, b);",
        new_text: "const sum = addNumbers(a, b);",
      });

      if (editCallsite.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.edit on index.ts callsite failed",
        });
      }

      // 5. Run test suite to verify coordinated change
      const execResult = await agent.callTool("workspace.exec", {
        project_id: projectId,
        argv: ["npm", "test"],
      });

      if (execResult.isError) {
        return metrics.finalizeScenario("two-related-edits", false, {
          error: "workspace.exec failed",
        });
      }

      const execStructured = execResult.structuredContent as
        | { exit_code?: number }
        | undefined;

      const success =
        execStructured?.exit_code === 0 &&
        runtime.getFile("src/math.ts").includes("addNumbers") &&
        runtime.getFile("src/index.ts").includes("addNumbers(a, b)");

      return metrics.finalizeScenario("two-related-edits", success, {
        details: { coordinatedFiles: ["src/math.ts", "src/index.ts"] },
      });
    } catch (error) {
      return metrics.finalizeScenario("two-related-edits", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
