import { expect, it } from "vitest";
import { deploymentWorkflowConfig, ENVIRONMENTS } from "../src/index.ts";

it("projects separate Workflow names and explicit provider policy for each environment", () => {
  const configs = Object.values(ENVIRONMENTS).map(deploymentWorkflowConfig);
  expect(configs.map((config) => config.name)).toEqual([
    "deployment-local",
    "deployment-dev",
    "deployment-prd",
    "deployment-test",
  ]);
  for (const config of configs) {
    expect(config).toMatchObject({
      binding: "DEPLOYMENT_WORKFLOW",
      class_name: "DeploymentWorkflow",
      concurrency: { limit: 1 },
      default_retention: {
        success_retention: "3 days",
        error_retention: "3 days",
      },
    });
    expect(config.name.length).toBeLessThanOrEqual(64);
  }
});
