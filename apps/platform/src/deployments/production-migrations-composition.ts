import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { migrationFailure } from "./migration-errors.js";
import { ProductionMigrationService } from "./production-migrations.js";

/** Fresh deployment source reader; separate observer can inspect a lost apply. */
export function createProductionMigrationService(
  db: Database,
  env: Env,
  deploymentId: string,
) {
  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.PRODUCTION_D1_API_TOKEN)
    throw migrationFailure("configuration");
  const runner = env.PRODUCTION_MIGRATION_RUNNER.get(
    env.PRODUCTION_MIGRATION_RUNNER.idFromName(deploymentId),
  );
  const observer = env.PRODUCTION_MIGRATION_RUNNER.get(
    env.PRODUCTION_MIGRATION_RUNNER.idFromName(`${deploymentId}:observer`),
  );
  const service = new ProductionMigrationService(
    db,
    {
      read: (record, sha, deadlineMs) => runner.read(record, sha, deadlineMs),
    },
    {
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      inspect: (id, deadlineMs) => observer.inspect(id, deadlineMs),
      apply: (id, bundle, deadlineMs) =>
        runner.apply(id, bundle.files, deadlineMs),
    },
    getRuntimeConfig(env).deployments.deploymentTimeoutMs,
  );
  return { migrate: () => service.migrate(deploymentId) };
}
