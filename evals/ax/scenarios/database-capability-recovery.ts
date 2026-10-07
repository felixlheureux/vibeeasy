import type { AxScenario } from "../types.js";

export const databaseCapabilityRecoveryScenario: AxScenario = {
  name: "database-capability-recovery",
  description:
    "Database-disabled source returns an actionable capability error then enables capability through the semantic tool without automatic retry or source rewrite",
  async run(harness) {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;
    runtime.nextEnsureDatabaseNotEnabled = true;
    const result = await agent.callTool("workspace.ensure", {
      project_id: projectId,
    });
    const content = result.content.find((item) => item.type === "text");
    const error = content?.type === "text" ? JSON.parse(content.text) : {};
    const enabled = await agent.callTool("projects.database.enable", {
      project_id: projectId,
    });
    const nextAction =
      enabled.content.find((item) => item.type === "text")?.text ?? "";
    const success =
      result.isError === true &&
      error.code === "project.database_not_enabled" &&
      error.retry === "after_user_action" &&
      error.next_action === "enable_project_database" &&
      String(error.message ?? error.detail).includes(
        "projects.database.enable",
      ) &&
      enabled.isError !== true &&
      enabled.structuredContent?.database_enabled === true &&
      nextAction.includes("workspace tools") &&
      nextAction.includes("no Live DB created") &&
      runtime.commandsRun.length === 0 &&
      runtime.checkpoints.length === 0;
    return metrics.finalizeScenario("database-capability-recovery", success, {
      details: { automaticRetry: false },
    });
  },
};
