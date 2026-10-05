import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const editCheckpointScenario: AxScenario = {
  name: "edit-checkpoint",
  description:
    "Edit configuration with workspace.edit and save durable Project source/development DB and queue production with workspace.checkpoint",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Apply edit to config
      const editResult = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/config.ts",
        old_text: "  debug: true,",
        new_text: "  debug: false,",
      });

      if (editResult.isError) {
        return metrics.finalizeScenario("edit-checkpoint", false, {
          error: "workspace.edit failed",
        });
      }

      // 2. Checkpoint workspace
      const checkpointResult = await agent.callTool("workspace.checkpoint", {
        project_id: projectId,
        message: "disable debug in config",
      });

      if (checkpointResult.isError) {
        return metrics.finalizeScenario("edit-checkpoint", false, {
          error: "workspace.checkpoint failed",
        });
      }

      const structured = checkpointResult.structuredContent as
        | {
            checkpointed?: boolean;
            deployment?: {
              deployment_id?: string;
              status?: string;
              handoff?: string;
            };
          }
        | undefined;

      const success =
        structured?.checkpointed === true &&
        structured.deployment?.deployment_id?.startsWith("dep_") === true &&
        structured.deployment.status === "queued" &&
        structured.deployment.handoff === "pending" &&
        runtime.checkpoints.length === 1 &&
        runtime.checkpoints[0]?.message === "disable debug in config" &&
        runtime.getFile("src/config.ts").includes("debug: false");

      return metrics.finalizeScenario("edit-checkpoint", success, {
        details: { checkpointed: structured?.checkpointed },
      });
    } catch (error) {
      return metrics.finalizeScenario("edit-checkpoint", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
