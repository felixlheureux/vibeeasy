import { DEFAULT_FIXTURE_FILES } from "../fixtures.js";
import { AxHarness } from "../harness.js";
import type { AxScenario } from "../types.js";

// Scripted public-tool evidence, not a model's conversational choices or real
// provider durability. The fresh client receives source only, never chat history.
export const projectBriefContinuityScenario: AxScenario = {
  name: "project-brief-continuity",
  description:
    "Create a missing brief, recover a stale exact edit, save and resume from source in a fresh client",
  async run(harness) {
    harness.reset();
    const { agent, projectId, runtime, metrics } = harness;
    let fresh: AxHarness | undefined;
    const brief =
      "# Meal planner\n\n## Goal\nPlan household meals.\n\n## Agreed scope\nWeekly planning; no payments.\n\n## Important decisions\nKeep user recipes.\n\n## Current status\nPlanning verified.\n\n## Next step\nRecipe search.\n";
    try {
      const missing = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "PROJECT.md",
      });
      if (
        !missing.isError ||
        JSON.parse(String(missing.content[0]?.text)).code !==
          "workspace.file_not_found"
      )
        throw new Error("Missing brief must return the specific file error");
      // Inspect surrounding source before reconstructing the absent brief.
      const listed = await agent.callTool("workspace.list", {
        project_id: projectId,
      });
      const files = listed.structuredContent?.files as
        | Array<{ path: string }>
        | undefined;
      if (
        listed.isError ||
        listed.structuredContent?.truncated !== false ||
        !files ||
        files.some((file) => file.path === "PROJECT.md")
      )
        throw new Error("Cannot establish missing brief from listing");
      const created = await agent.callTool("workspace.write", {
        project_id: projectId,
        path: "PROJECT.md",
        content: brief,
      });
      if (created.isError) throw new Error("Brief creation failed");
      const read = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "PROJECT.md",
      });
      if (read.isError || read.structuredContent?.content !== brief)
        throw new Error("Brief inspection failed");
      // Another client changes the exact context between observation and edit.
      runtime.setFile(
        "PROJECT.md",
        brief.replace("Recipe search.", "Shared recipes."),
      );
      const stale = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "PROJECT.md",
        old_text: "Recipe search.",
        new_text: "Shopping list.",
      });
      if (
        !stale.isError ||
        JSON.parse(String(stale.content[0]?.text)).code !==
          "edit.context_not_found"
      )
        throw new Error("Stale brief edit must conflict");
      const current = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "PROJECT.md",
      });
      if (
        current.isError ||
        !String(current.structuredContent?.content).includes("Shared recipes.")
      )
        throw new Error("Conflict inspection failed");
      const edited = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "PROJECT.md",
        old_text: "Shared recipes.",
        new_text: "Shopping list.",
      });
      if (edited.isError) throw new Error("Brief recovery failed");
      const saved = await agent.callTool("workspace.checkpoint", {
        project_id: projectId,
        message: "save Project brief",
      });
      if (saved.isError || saved.structuredContent?.checkpointed !== true)
        throw new Error("Save was not certified");
      const savedBrief = runtime.getFile("PROJECT.md");
      fresh = await AxHarness.create({
        ...DEFAULT_FIXTURE_FILES,
        "PROJECT.md": savedBrief,
      });
      const discovered = await fresh.agent.callTool("projects.search", {
        query: "Fixture Project",
        limit: 1,
      });
      if (discovered.isError) throw new Error("Fresh Project discovery failed");
      const resumed = await fresh.agent.callTool("workspace.read", {
        project_id: projectId,
        path: "PROJECT.md",
      });
      const source = await fresh.agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
      });
      const success =
        !resumed.isError &&
        !source.isError &&
        resumed.structuredContent?.content === savedBrief &&
        savedBrief.includes("Keep user recipes.") &&
        savedBrief.includes("Shopping list.") &&
        runtime.checkpoints.length === 1;
      return metrics.finalizeScenario("project-brief-continuity", success);
    } catch (error) {
      return metrics.finalizeScenario("project-brief-continuity", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await fresh?.close();
    }
  },
};
