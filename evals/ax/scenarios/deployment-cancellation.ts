import type { AxScenario } from "../types.js";

export const deploymentCancellationScenario: AxScenario = {
  name: "deployment-cancellation",
  description:
    "Discover release controls and continue through cancellation using model content without rollback claims.",
  async run(harness) {
    harness.reset();
    const { agent, metrics, projectId } = harness;
    try {
      const observed = await agent.callTool("production.inspect", {
        project_id: projectId,
      });
      const text = (result: typeof observed) =>
        result.content
          .filter((item) => item.type === "text")
          .map((item) => item.text)
          .join("\n");
      const deploymentId = text(observed).match(
        /deployment_id: (dep_[a-z0-9]{26})/,
      )?.[1];
      if (!deploymentId) throw new Error("Release selector missing");
      const args = { project_id: projectId, deployment_id: deploymentId };
      const cancelled = await agent.callTool("deployments.cancel", args);
      const repeated = await agent.callTool("deployments.cancel", args);
      const inspected = await agent.callTool("deployments.inspect", args);
      const success =
        [cancelled, repeated, inspected].every(
          (result) =>
            !result.isError &&
            text(result).includes("status: cancelled") &&
            text(result).includes(deploymentId),
        ) && text(cancelled).includes("cancellation never means rollback");
      return metrics.finalizeScenario("deployment-cancellation", success);
    } catch (error) {
      return metrics.finalizeScenario("deployment-cancellation", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
