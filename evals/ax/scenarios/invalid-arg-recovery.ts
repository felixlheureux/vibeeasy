import { PublicErrorSchema } from "@vibeeasy/contracts";
import { VibeEasyError } from "../../../apps/platform/src/errors.js";
import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const invalidArgRecoveryScenario: AxScenario = {
  name: "invalid-arg-recovery",
  description:
    "Attempt a tool call with missing required arguments, receive validation error, repair arguments, and succeed",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    try {
      // 1. Call workspace.read with missing required 'path'
      const invalidCall = await agent.callTool("workspace.read", {
        project_id: projectId,
        // Missing 'path'
        start_line: 1,
      });

      // Must fail validation
      if (!invalidCall.isError) {
        return metrics.finalizeScenario("invalid-arg-recovery", false, {
          error: "Invalid argument call did not fail as expected",
        });
      }

      // 2. Repair arguments and retry with valid payload
      const validCall = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 10,
      });

      if (validCall.isError) {
        return metrics.finalizeScenario("invalid-arg-recovery", false, {
          error: "Repaired tool call failed",
        });
      }

      const structured = validCall.structuredContent as
        | { path?: string; content?: string }
        | undefined;

      const success = structured?.path === "src/index.ts";

      // Inject at the owned runtime port; the real public MCP runner/SDK builds
      // the returned text. A clear cause does not authorize replay after unknown work.
      harness.runtime.nextReadError = new VibeEasyError(
        "workspace.outcome_unknown",
        {
          cause: new Error(
            "Provider connection closed after possible execution token=AX_CANARY",
          ),
          diagnostic: { phase: "workspace_prepare" },
        },
      );
      const unknown = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
      });
      const text = unknown.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const body = PublicErrorSchema.parse(JSON.parse(text));
      if (
        !unknown.isError ||
        body.retry !== "inspect_first" ||
        body.next_action !== "inspect_workspace_before_retry" ||
        !text.includes("Provider connection closed after possible execution") ||
        text.includes("AX_CANARY") ||
        body.explanation?.phase !== "workspace_prepare"
      )
        throw new Error(
          "Unknown outcome lost its useful cause or safe recovery guidance",
        );
      const observed = await agent.callTool("workspace.status", {
        project_id: projectId,
      });
      if (
        observed.isError ||
        harness.runtime.commandsRun.length ||
        harness.runtime.checkpoints.length
      )
        throw new Error(
          "Unknown outcome recovery must inspect without replaying work",
        );

      return metrics.finalizeScenario("invalid-arg-recovery", success, {
        details: {
          recovered: true,
          usefulCauseRetained: true,
          unknownInspectedWithoutReplay: true,
        },
      });
    } catch (error) {
      return metrics.finalizeScenario("invalid-arg-recovery", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
