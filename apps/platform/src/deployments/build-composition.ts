import { getEnvironmentConfig } from "@vibeeasy/config";
import { formatProjectId, productionApplicationUrl } from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { enrichError, getDiagnosticContext } from "../errors.js";
import { restoreNativeFailureContext } from "../sandbox/native-error.js";
import { DeploymentBuilder, type DeploymentBuildRuntime } from "./builder.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

function restoreBuildFailure(error: unknown): never {
  const outcome =
    error instanceof Error &&
    error.name === "VibeEasyError" &&
    "code" in error &&
    error.code === "deployment.failed" &&
    "outcome" in error
      ? error.outcome
      : undefined;
  restoreNativeFailureContext(error);
  if (outcome === "safe" || outcome === "never" || outcome === "unknown")
    throw enrichError(
      new DeploymentPhaseFailure(outcome, error),
      getDiagnosticContext(error) ?? {},
    );
  throw error;
}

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
        restoreBuildFailure(error);
      }
    },
    async inspect(identity, deadlineMs) {
      const observation = await runtime
        .inspect(identity, deadlineMs)
        .catch(restoreBuildFailure);
      if (observation.status === "unknown" && observation.failure)
        restoreBuildFailure(observation.failure);
      return observation;
    },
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
