import type { Database } from "@vibeeasy/db";
import { type Env, getRuntimeConfig } from "../env.js";
import { receiveNativeFailure } from "../sandbox/native-error.js";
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
      // An uncertain apply can fence its runner until eviction. Source observation
      // uses the independent observer, whose read destroys compute before ledger.
      read: async (record, sha, deadlineMs) => {
        try {
          return await observer.read(record, sha, deadlineMs);
        } catch (error) {
          receiveNativeFailure(error);
        }
      },
    },
    {
      accountId: env.CLOUDFLARE_ACCOUNT_ID,
      admission: (id, digest, deadlineMs) =>
        runner.admission(id, digest, deadlineMs).catch(receiveNativeFailure),
      inspect: (id, deadlineMs) =>
        observer.inspect(id, deadlineMs).catch(receiveNativeFailure),
      apply: (id, bundle, deadlineMs) =>
        runner.apply(id, bundle.files, deadlineMs).catch(receiveNativeFailure),
    },
    getRuntimeConfig(env).deployments.deploymentTimeoutMs,
  );
  return {
    migrate: () => service.migrate(deploymentId),
    reconcile: () => service.reconcile(deploymentId),
  };
}
