import { getEnvironmentConfig } from "@vibeeasy/config";
import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { CloudflareD1 } from "./cloudflare-d1.js";
import {
  ProductionDatabaseService,
  productionDatabaseFailure,
} from "./production-database.js";

/** Lazy deployment-only composition; never constructed by Project/IDE adapters. */
export function createProductionDatabaseService(
  db: Database,
  env: Env,
): ProductionDatabaseService {
  const environment = getEnvironmentConfig(
    env.VIBEEASY_ENVIRONMENT,
  ).environment;
  if (environment === "local") throw productionDatabaseFailure("configuration");
  return new ProductionDatabaseService(
    db,
    new CloudflareD1({
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      apiToken: env.PRODUCTION_D1_API_TOKEN ?? "",
    }),
    environment === "production"
      ? "prd"
      : environment === "test"
        ? "test"
        : "dev",
    getRuntimeConfig(env).operations.defaultOperationTimeoutMs,
  );
}
