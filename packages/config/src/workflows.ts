import type { EnvironmentConfig } from "./environments.ts";

/** Provider execution policy, separate from Task-81 product admission policy. */
export function deploymentWorkflowConfig(config: EnvironmentConfig) {
  const suffix = {
    local: "local",
    development: "dev",
    production: "prd",
    test: "test",
  }[config.environment];
  return {
    binding: "DEPLOYMENT_WORKFLOW",
    name: `deployment-${suffix}`,
    class_name: "DeploymentWorkflow",
    concurrency: { limit: 1 },
    // Fit both free and paid accounts; PostgreSQL keeps durable product history.
    default_retention: {
      success_retention: "3 days",
      error_retention: "3 days",
    },
  };
}
