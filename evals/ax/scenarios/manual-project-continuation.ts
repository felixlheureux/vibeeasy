import { PublicErrorSchema } from "@vibeeasy/contracts";
import { VibeEasyError } from "../../../apps/platform/src/errors.js";
import { DEFAULT_FIXTURE_FILES } from "../fixtures.js";
import type { AxScenario } from "../types.js";

/** Scripted handoff; no model, dashboard creation or durability claim. */
export const manualProjectContinuationScenario: AxScenario = {
  name: "manual-project-continuation",
  description:
    "Continue the exact manually created Project without another catalog/create or a framework interview",
  async run(harness) {
    const brief = "# Salon\nShow services and opening hours.\n";
    harness.reset({ ...DEFAULT_FIXTURE_FILES, "PROJECT.md": brief });
    const { agent, projectId, metrics, runtime } = harness;
    try {
      const inspected = await agent.callTool("projects.inspect", {
        project_id: projectId,
      });
      if (inspected.isError || inspected.structuredContent?.id !== projectId)
        throw new Error("Manual Project identity was not verified");
      const context = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "PROJECT.md",
      });
      const source = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/math.ts",
      });
      if (
        context.isError ||
        source.isError ||
        context.structuredContent?.content !== brief
      )
        throw new Error("Existing context/source was not inspected");
      runtime.nextReadError = new VibeEasyError(
        "workspace.source_continuity_unknown",
        {
          cause: new Error("Working source generation cannot be verified"),
          diagnostic: { phase: "source.continuity" },
        },
      );
      const fenced = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/math.ts",
      });
      const text = fenced.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const body = PublicErrorSchema.parse(JSON.parse(text));
      if (
        !fenced.isError ||
        body.code !== "workspace.source_continuity_unknown" ||
        body.retry !== "inspect_first" ||
        body.next_action !== "inspect_workspace_before_retry" ||
        !text.includes("Working source generation cannot be verified") ||
        runtime.commandsRun.length ||
        runtime.checkpoints.length
      )
        throw new Error(
          "Continuation fence lost its explanation or admitted unsafe recovery",
        );
      return metrics.finalizeScenario(
        "manual-project-continuation",
        runtime.getFile("PROJECT.md") === brief,
        {
          details: {
            setup: "manual",
            projectId,
            sourcePreserved: true,
            usefulFenceRetained: true,
            summary:
              "I found your existing Salon Project and read its source. No changes have been made yet.",
            summaryOrigin: "scripted reference, not model output",
          },
        },
      );
    } catch (error) {
      return metrics.finalizeScenario("manual-project-continuation", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
