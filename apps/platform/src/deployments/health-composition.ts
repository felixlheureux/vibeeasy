import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { DeploymentActivation } from "./activation.js";
import { CloudflareCandidateHealth } from "./cloudflare-health.js";
import { productionHealthPhase } from "./health.js";
import { KVProductionRoutes } from "./kv-routes.js";
import { createDeploymentPublisher } from "./publish-composition.js";
import type { DeploymentPhaseContext } from "./service.js";

/** Lazy construction keeps configuration/provider failures in canonical phase settlement. */
export function productionHealthAndActivation(db: Database, env: Env) {
  const health = () =>
    productionHealthPhase(
      createDeploymentPublisher(db, env),
      new CloudflareCandidateHealth(
        env.DISPATCHER,
        getRuntimeConfig(env).deployments,
      ),
      getRuntimeConfig(env).deployments,
    );
  const activate = () =>
    new DeploymentActivation(
      db,
      createDeploymentPublisher(db, env),
      new KVProductionRoutes(env.PRODUCTION_ROUTES),
      getRuntimeConfig(env).deployments.deploymentTimeoutMs,
    );
  return {
    health: {
      execute: (context: DeploymentPhaseContext) => health().execute(context),
      reconcile: (context: DeploymentPhaseContext) =>
        health().reconcile(context),
    },
    activate: {
      execute: (context: DeploymentPhaseContext) => activate().execute(context),
      reconcile: (context: DeploymentPhaseContext) =>
        activate().reconcile(context),
    },
  };
}
