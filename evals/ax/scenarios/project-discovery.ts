import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const projectDiscoveryScenario: AxScenario = {
  name: "project-discovery",
  description:
    "Discover accessible Projects, inspect Project metadata, list workspace files, and inspect workspace status",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    try {
      // 1. List Projects in workspace
      const listProjects = await agent.callTool("projects.list", {});

      if (listProjects.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "projects.list failed",
        });
      }

      // 2. Inspect target Project
      const inspectProject = await agent.callTool("projects.inspect", {
        project_id: projectId,
      });

      if (inspectProject.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "projects.inspect failed",
        });
      }

      const inspectText = inspectProject.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      if (
        !inspectText.includes("database_enabled: true") ||
        inspectProject.structuredContent?.database_enabled !== true
      ) {
        throw new Error(
          "Project database capability is missing from discovery",
        );
      }

      // 3. List workspace files
      const listFiles = await agent.callTool("workspace.list", {
        project_id: projectId,
      });

      if (listFiles.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "workspace.list failed",
        });
      }

      const nested = await agent.callTool("workspace.list", {
        project_id: projectId,
        path: "src",
      });
      if (nested.isError) throw new Error("Nested listing failed");

      // 4. Check workspace status without waking compute
      const statusResult = await agent.callTool("workspace.status", {
        project_id: projectId,
      });

      if (statusResult.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "workspace.status failed",
        });
      }

      const filesStructured = listFiles.structuredContent as
        | { files?: Array<{ path: string }> }
        | undefined;
      const statusStructured = statusResult.structuredContent as
        | {
            workspace?: { status: string };
            development_process?: { status: string };
          }
        | undefined;

      const hasRequiredFiles = Boolean(
        filesStructured?.files?.some((f) => f.path === "package.json") &&
          filesStructured?.files?.some((f) => f.path === "src") &&
          (
            nested.structuredContent?.files as
              | Array<{ path: string }>
              | undefined
          )?.some((f) => f.path === "src/index.ts"),
      );

      const readinessText = statusResult.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const success =
        hasRequiredFiles &&
        readinessText.includes("development_process: running") &&
        statusStructured?.development_process?.status === "running" &&
        !/preview:|preview_start/.test(readinessText) &&
        readinessText.includes("local Playwright") &&
        statusStructured?.workspace?.status === "ready" &&
        Object.keys(statusStructured.workspace).length === 1;

      return metrics.finalizeScenario("project-discovery", success, {
        details: {
          fileCount: filesStructured?.files?.length,
          workspaceStatus: statusStructured?.workspace?.status,
        },
      });
    } catch (error) {
      return metrics.finalizeScenario("project-discovery", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
