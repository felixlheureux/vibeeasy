import { NATIVE_VERIFICATION_EXAMPLE } from "@vibeeasy/contracts";
import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const editExecTestScenario: AxScenario = {
  name: "edit-exec-test",
  description:
    "Modify source code with workspace.edit and verify tests pass with workspace.exec",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, metrics, runtime } = harness;
    const { projectId } = harness;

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

      const ready = await agent.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });
      if (ready.isError) throw new Error("Runtime startup failed");
      const verified = await agent.callTool("workspace.exec", {
        project_id: projectId,
        argv: [
          "node",
          "--input-type=module",
          "-e",
          NATIVE_VERIFICATION_EXAMPLE,
        ],
      });
      if (
        verified.isError ||
        verified.structuredContent?.execution_outcome !== "completed" ||
        verified.structuredContent?.exit_code !== 0
      ) {
        await agent.callTool("workspace.processes", { project_id: projectId });
        throw new Error(
          "Browser verification unverified; inspect before replay",
        );
      }
      const path = String(verified.structuredContent.stdout).trim();
      if (!/^run-[a-zA-Z0-9]+\/result\.png$/.test(path))
        throw new Error("Untrusted verification path; inspect run files");
      let cleanupConfirmed = false;
      try {
        const image = await agent.callTool("workspace.read_image", {
          project_id: projectId,
          path,
        });
        if (
          image.isError ||
          image.content.filter((item) => item.type === "image").length !== 1
        )
          throw new Error("Visual verification unverified");
      } finally {
        const cleanup = await agent.callTool("workspace.exec", {
          project_id: projectId,
          argv: [
            "rm",
            "-rf",
            "/workspace/.vibeeasy/verification/" +
              path.slice(0, path.lastIndexOf("/")),
          ],
        });
        cleanupConfirmed =
          !cleanup.isError &&
          cleanup.structuredContent?.execution_outcome === "completed" &&
          cleanup.structuredContent?.exit_code === 0;
      }
      if (!cleanupConfirmed)
        throw new Error("Cleanup unconfirmed; inspect before further work");
      const saved = await agent.callTool("workspace.checkpoint", {
        project_id: projectId,
      });
      if (saved.isError || saved.structuredContent?.checkpointed !== true)
        throw new Error("Checkpoint failed");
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
