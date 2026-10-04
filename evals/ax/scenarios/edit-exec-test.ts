import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const editExecTestScenario: AxScenario = {
  name: "edit-exec-test",
  description:
    "Modify source code with workspace.edit and verify tests pass with workspace.exec",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, metrics, runtime } = harness;
    let projectId: string;

    try {
      // Explicit new intent requires only name; selection comes from the result.
      const created = await agent.callTool("projects.create", {
        name: "Fixture Project",
      });
      if (created.isError || typeof created.structuredContent?.id !== "string")
        throw new Error("Name-only creation failed");
      projectId = created.structuredContent.id;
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

      if (
        execResult.structuredContent?.execution_outcome !== "completed" ||
        execResult.structuredContent?.exit_code !== 0
      ) {
        // A timeout may have left effects. Observe before any replay, and
        // never save/report a verified increment from uncertain test output.
        await agent.callTool("workspace.read", {
          project_id: projectId,
          path: "src/math.ts",
        });
        return metrics.finalizeScenario("edit-exec-test", false, {
          error: "Checks did not complete successfully; inspect before replay",
        });
      }

      const saved = await agent.callTool("workspace.checkpoint", {
        project_id: projectId,
      });
      if (saved.isError || saved.structuredContent?.checkpointed !== true)
        throw new Error("Checkpoint failed");
      // browser.open owns preview preparation; no preceding ensure call.
      const opened = await agent.callTool("browser.open", {
        project_id: projectId,
      });
      if (opened.isError) throw new Error("Browser open failed");
      const inspected = await agent.callTool("browser.inspect", {
        project_id: projectId,
      });
      if (inspected.isError) throw new Error("Browser inspect failed");
      const closed = await agent.callTool("browser.close", {
        project_id: projectId,
      });
      if (closed.isError) throw new Error("Browser close failed");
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
