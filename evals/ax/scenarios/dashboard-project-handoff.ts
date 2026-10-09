import { MCP_SERVER_INSTRUCTIONS } from "../../../apps/platform/src/mcp/instructions.js";
import type { AxScenario } from "../types.js";

/** Scripted policy fixture: verifies tools/results and the instructed handoff,
 * without claiming an inference-model evaluation.
 */
export const dashboardProjectHandoffScenario: AxScenario = {
  name: "dashboard-project-handoff",
  description:
    "New game intent with no Project stops at dashboard guidance; a later Project is selected and read",
  async run(harness) {
    harness.reset();
    const { agent, metrics, projectId } = harness;
    try {
      harness.setProjectAvailable(false);
      const listed = await agent.callTool("projects.list", { limit: 3 });
      if (listed.isError)
        throw new Error("Discovery failed; do not treat as empty");
      const projects = listed.structuredContent?.projects;
      if (!Array.isArray(projects) || projects.length)
        throw new Error("Expected empty catalog");
      const guidance =
        "Create a Game Project in the VibeEasy dashboard, then I can select it and build your game.";
      const discovered = await agent.listTools();
      if (discovered.tools.some((tool) => tool.name === "projects.create"))
        throw new Error("Machine creation remains exposed");
      if (
        !MCP_SERVER_INSTRUCTIONS.includes(
          "zero matches directs user to create a Project in the VibeEasy dashboard",
        )
      )
        throw new Error("Missing empty/new intent guidance");
      if (metrics.finalizeScenario("empty", true).metrics.totalToolCalls !== 1)
        throw new Error("Empty intent looped or mutated");
      // A subsequent human dashboard creation makes a Project available.
      harness.setProjectAvailable(true);
      const found = await agent.callTool("projects.search", {
        query: "Fixture Project",
        limit: 3,
      });
      const rows = found.structuredContent?.projects as
        | { id: string }[]
        | undefined;
      if (found.isError || rows?.length !== 1 || rows[0]?.id !== projectId)
        throw new Error("Could not rediscover created Project");
      const inspected = await agent.callTool("projects.inspect", {
        project_id: rows[0].id,
      });
      const source = await agent.callTool("workspace.read", {
        project_id: rows[0].id,
        path: "src/math.ts",
      });
      if (inspected.isError || source.isError)
        throw new Error("Existing development failed");
      return metrics.finalizeScenario("dashboard-project-handoff", true, {
        details: { intent: "build me a new game", guidance },
      });
    } catch (error) {
      return metrics.finalizeScenario("dashboard-project-handoff", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      harness.setProjectAvailable(true);
    }
  },
};
