import { expect, it } from "vitest";
import {
  deploymentWorkflowConfig,
  ENVIRONMENTS,
  resolveQuotaPolicy,
} from "../src/index.ts";

it("projects separate Workflow names and explicit provider policy for each environment", () => {
  const configs = Object.values(ENVIRONMENTS).map((env) =>
    deploymentWorkflowConfig(env),
  );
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

it("projects the validated global budget and rejects unsafe capacity", () => {
  const policy = resolveQuotaPolicy({
    deployments: { maxConcurrentDeployments: 3 },
  });
  expect(
    deploymentWorkflowConfig(ENVIRONMENTS.test, policy).concurrency.limit,
  ).toBe(3);
  for (const maxConcurrentDeployments of [0, 1.5, 101])
    expect(() =>
      resolveQuotaPolicy({ deployments: { maxConcurrentDeployments } }),
    ).toThrow();
});
