import { MCP_SERVER_INSTRUCTIONS } from "../../../apps/platform/src/mcp/instructions.js";
import type { AxScenario } from "../types.js";

/** Scripted policy fixture: verifies tools/results and the instructed handoff,
 * without claiming an inference-model evaluation.
 */
export const dashboardProjectHandoffScenario: AxScenario = {
  name: "dashboard-project-handoff",
  description:
    "Explicit new game creates after discovery/catalog; brainstorm stays read-only and lost response recovers by search",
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
      // Brainstorm/continuation uses discovery only; explicit new-game intent
      // selects an included catalog row before creation. These are scripted
      // contract decisions, not proof that the backend can infer chat consent.
      if (
        !MCP_SERVER_INSTRUCTIONS.includes(
          "exploration/connection/brainstorming never create/reopen",
        )
      )
        throw new Error("Missing no-create intent guidance");
      if (
        metrics.finalizeScenario("brainstorm", true).metrics.totalToolCalls !==
        1
      )
        throw new Error("Brainstorm mutated");
      const catalog = await agent.callTool("projects.catalog", {});
      if (catalog.isError) throw new Error("Catalog failed");
      const created = await agent.callTool("projects.create", {
        name: "Fixture Project",
        template: "game",
        database_enabled: false,
      });
      const text = created.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");
      if (
        created.isError ||
        !text.includes(projectId) ||
        !text.includes("Creation does not establish Working or Live readiness")
      )
        throw new Error("Creation lacked truthful content-only continuation");
      // Discard the response and recover by discovery, never a renamed create.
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
        details: {
          intent: "build me a new game",
          recovery: "search/inspect same Project",
        },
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
