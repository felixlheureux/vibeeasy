import type { Database } from "@vibeeasy/db";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { CloudflareProductionPublisher } from "./cloudflare-publisher.js";
import { liveAppAuthResolver } from "./live-app-auth.js";
import { R2DeploymentArtifactReader } from "./publication-artifact.js";
import { DeploymentPublisher } from "./publisher.js";
import type { DeploymentPhaseContext } from "./service.js";

/** Lazy phase composition keeps provider configuration failures inside phase settlement. */
export function productionPublishPhase(db: Database, env: Env) {
  const service = () => createDeploymentPublisher(db, env);
  return {
    execute: (context: DeploymentPhaseContext) => service().execute(context),
    reconcile: (context: DeploymentPhaseContext) =>
      service().reconcile(context),
  };
}

export function createDeploymentPublisher(db: Database, env: Env) {
  return new DeploymentPublisher(
    db,
    new CloudflareProductionPublisher({
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      namespace: env.VIBEEASY_DISPATCH_NAMESPACE ?? "",
      apiToken: env.PRODUCTION_WFP_API_TOKEN ?? "",
    }),
    new R2DeploymentArtifactReader(
      env.DEPLOYMENT_ARTIFACTS,
      getQuotaPolicy(env).deployments,
    ),
    getRuntimeConfig(env).deployments.deploymentTimeoutMs,
    liveAppAuthResolver(
      env.VIBEEASY_APP_AUTH_ROOT_SECRET,
      env.VIBEEASY_APPS_DOMAIN,
    ),
  );
}
