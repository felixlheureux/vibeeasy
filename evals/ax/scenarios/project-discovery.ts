import type { AxHarness } from "../harness.js";
import { FIXTURE_WORKSPACE_ID } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const projectDiscoveryScenario: AxScenario = {
  name: "project-discovery",
  description:
    "Discover accessible apps, inspect app metadata, list workspace files, and inspect workspace status",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, appId, metrics } = harness;

    try {
      // 1. List apps in workspace
      const listApps = await agent.callTool("apps.list", {
        workspace_id: FIXTURE_WORKSPACE_ID,
      });

      if (listApps.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "apps.list failed",
        });
      }

      // 2. Inspect target app
      const inspectApp = await agent.callTool("apps.inspect", {
        app_id: appId,
      });

      if (inspectApp.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "apps.inspect failed",
        });
      }

      // 3. List workspace files
      const listFiles = await agent.callTool("workspace.list", {
        app_id: appId,
      });

      if (listFiles.isError) {
        return metrics.finalizeScenario("project-discovery", false, {
          error: "workspace.list failed",
        });
      }

      // 4. Check workspace status without waking compute
      const statusResult = await agent.callTool("workspace.status", {
        app_id: appId,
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
        | { workspace?: { status: string } }
        | undefined;

      const hasRequiredFiles = Boolean(
        filesStructured?.files?.some((f) => f.path === "package.json") &&
          filesStructured?.files?.some((f) => f.path === "src/index.ts"),
      );

      const success =
        hasRequiredFiles && statusStructured?.workspace?.status === "ready";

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
