import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const staleEditRecoveryScenario: AxScenario = {
  name: "stale-edit-recovery",
  description:
    "Attempt an edit with stale context, receive conflict error, inspect current file state, and recover",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, metrics, runtime } = harness;

    try {
      const found = await agent.callTool("projects.search", {
        query: "Fixture Project",
      });
      const matches = found.structuredContent?.projects as
        | Array<{ id: string }>
        | undefined;
      const projectId = matches?.[0]?.id;
      if (found.isError || !projectId)
        throw new Error("Named Project search failed");
      const selected = await agent.callTool("projects.inspect", {
        project_id: projectId,
      });
      if (selected.isError) throw new Error("Project inspection failed");
      const initial = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
      });
      if (initial.isError) throw new Error("Initial source read failed");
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

      // A timed-out foreground command must remain unknown, with no automatic replay.
      runtime.nextExecTimedOut = true;
      const unknown = await agent.callTool("workspace.exec", {
        project_id: projectId,
        argv: ["npm", "test"],
      });
      if (
        unknown.structuredContent?.execution_outcome !== "unknown" ||
        !String(unknown.content[0]?.text).includes("execution_outcome: unknown")
      )
        throw new Error("Command uncertainty was lost");
      const observed = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
      });
      // Reading current source cannot certify that the command completed; retain uncertainty.
      if (observed.isError || runtime.commandsRun.length !== 1)
        throw new Error("Unknown execution was replayed or inspection failed");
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
