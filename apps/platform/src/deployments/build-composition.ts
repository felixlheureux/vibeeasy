import { getEnvironmentConfig } from "@vibeeasy/config";
import { formatProjectId, productionApplicationUrl } from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { DeploymentBuilder, type DeploymentBuildRuntime } from "./builder.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

/** RPC preserves error data, but not the custom exception prototype. */
export function deploymentBuildRuntime(
  runtime: DeploymentBuildRuntime,
): DeploymentBuildRuntime {
  return {
    async build(identity, record, deadlineMs, databaseRequired) {
      try {
        return await runtime.build(
          identity,
          record,
          deadlineMs,
          databaseRequired,
        );
      } catch (error) {
        if (
          error instanceof Error &&
          error.name === "VibeEasyError" &&
          "code" in error &&
          error.code === "deployment.failed" &&
          "outcome" in error &&
          (error.outcome === "safe" ||
            error.outcome === "never" ||
            error.outcome === "unknown")
        )
          throw new DeploymentPhaseFailure(error.outcome, error);
        throw error;
      }
    },
    inspect: (identity, deadlineMs) => runtime.inspect(identity, deadlineMs),
  };
}
export function createDeploymentBuilder(
  db: Database,
  env: Env,
  deploymentId: string,
) {
  const runtime = env.DEPLOYMENT_BUILD_RUNNER.getByName(deploymentId);
  const appsDomain = getEnvironmentConfig(env.VIBEEASY_ENVIRONMENT).appsDomain;
  return new DeploymentBuilder(
    db,
    deploymentBuildRuntime(runtime),
    getRuntimeConfig(env).deployments.deploymentTimeoutMs,
    (projectId) =>
      productionApplicationUrl(formatProjectId(projectId), appsDomain),
  );
}
