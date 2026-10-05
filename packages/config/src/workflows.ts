import type { EnvironmentConfig } from "./environments.ts";
import {
  DEFAULT_QUOTA_POLICY,
  type QuotaPolicy,
  validateQuotaPolicy,
} from "./policy.ts";

/** Native global queue projects the validated product execution budget. */
export function deploymentWorkflowConfig(
  config: EnvironmentConfig,
  policy: QuotaPolicy = DEFAULT_QUOTA_POLICY,
) {
  validateQuotaPolicy(policy);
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
    concurrency: { limit: policy.deployments.maxConcurrentDeployments },
    // Fit both free and paid accounts; PostgreSQL keeps durable product history.
    default_retention: {
      success_retention: "3 days",
      error_retention: "3 days",
    },
  };
}
