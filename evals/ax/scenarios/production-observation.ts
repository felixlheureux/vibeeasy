import type { AxScenario } from "../types.js";

export const productionObservationScenario: AxScenario = {
  name: "production-observation",
  description:
    "Observe an intended checkpoint release using model content; queued never means published.",
  async run(harness) {
    harness.reset();
    const { agent, metrics, projectId } = harness;
    try {
      const saved = await agent.callTool("workspace.checkpoint", {
        project_id: projectId,
      });
      const saveText = saved.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const savedDeploymentId = saveText.match(/dep_[a-z0-9]{26}/)?.[0];
      if (
        !saveText.includes("deployments.inspect") ||
        !saveText.includes("not live production") ||
        !savedDeploymentId
      )
        throw new Error("Checkpoint follow-up missing");
      const production = await agent.callTool("production.inspect", {
        project_id: projectId,
      });
      const text = production.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const deploymentId = text.match(/deployment_id: (dep_[a-z0-9]{26})/)?.[1];
      if (
        saved.isError ||
        production.isError ||
        !deploymentId ||
        deploymentId !== savedDeploymentId ||
        !text.includes("current: none") ||
        !text.includes("status: queued")
      )
        throw new Error("Queued release observation missing");
      const release = await agent.callTool("deployments.inspect", {
        project_id: projectId,
        deployment_id: deploymentId,
      });
      const history = await agent.callTool("deployments.list", {
        project_id: projectId,
      });
      const releaseText = release.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const historyText = history.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      harness.observeSourceOnlyRelease();
      const sourceOnly = await agent.callTool("deployments.inspect", {
        project_id: projectId,
        deployment_id: deploymentId,
      });
      const sourceOnlyText = sourceOnly.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const success =
        !sourceOnly.isError &&
        sourceOnlyText.includes("database=skipped") &&
        sourceOnlyText.includes("migrate=skipped") &&
        sourceOnlyText.includes("publish=pending") &&
        !release.isError &&
        !history.isError &&
        releaseText.includes("build=pending") &&
        historyText.includes(deploymentId) &&
        historyText.includes("next_cursor: none");
      return metrics.finalizeScenario("production-observation", success);
    } catch (error) {
      return metrics.finalizeScenario("production-observation", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
