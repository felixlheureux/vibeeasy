import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const wholeFileFallbackScenario: AxScenario = {
  name: "whole-file-fallback",
  description:
    "Write a full new file using workspace.write and verify contents with workspace.read",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      const newSettingsContent = JSON.stringify(
        {
          telemetry: true,
          maxConnections: 10,
          retryPolicy: {
            attempts: 3,
            backoffMs: 200,
          },
        },
        null,
        2,
      );

      // 1. Write whole file
      const writeResult = await agent.callTool("workspace.write", {
        project_id: projectId,
        path: "src/settings.json",
        content: newSettingsContent,
      });

      if (writeResult.isError) {
        return metrics.finalizeScenario("whole-file-fallback", false, {
          error: "workspace.write failed",
        });
      }

      // 2. Read back file to verify
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/settings.json",
        start_line: 1,
        limit: 20,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("whole-file-fallback", false, {
          error: "workspace.read failed after write",
        });
      }

      const structured = readResult.structuredContent as
        | { content?: string }
        | undefined;

      const success =
        structured?.content === newSettingsContent &&
        runtime.getFile("src/settings.json") === newSettingsContent;

      return metrics.finalizeScenario("whole-file-fallback", success, {
        details: { verified: true },
      });
    } catch (error) {
      return metrics.finalizeScenario("whole-file-fallback", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
