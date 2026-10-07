import type { AxScenario } from "../types.js";

export const databaseCapabilityRecoveryScenario: AxScenario = {
  name: "database-capability-recovery",
  description:
    "Database-disabled source returns an actionable capability error without automatic retry or source rewrite",
  async run(harness) {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;
    runtime.nextEnsureDatabaseNotEnabled = true;
    const result = await agent.callTool("workspace.ensure", {
      project_id: projectId,
    });
    const content = result.content.find((item) => item.type === "text");
    const error = content?.type === "text" ? JSON.parse(content.text) : {};
    const success =
      result.isError === true &&
      error.code === "project.database_not_enabled" &&
      error.retry === "after_user_action" &&
      error.next_action === "enable_project_database" &&
      runtime.commandsRun.length === 0;
    return metrics.finalizeScenario("database-capability-recovery", success, {
      details: { automaticRetry: false },
    });
  },
};
