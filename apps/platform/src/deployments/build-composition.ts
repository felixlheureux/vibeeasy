import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { DeploymentBuilder } from "./builder.js";
export function createDeploymentBuilder(
  db: Database,
  env: Env,
  deploymentId: string,
) {
  const runtime = env.DEPLOYMENT_BUILD_RUNNER.getByName(deploymentId);
  return new DeploymentBuilder(
    db,
    {
      build: (identity, record, deadlineMs) =>
        runtime.build(identity, record, deadlineMs),
      inspect: (identity, deadlineMs) => runtime.inspect(identity, deadlineMs),
    },
    getRuntimeConfig(env).deployments.deploymentTimeoutMs,
  );
}
