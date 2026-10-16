import type { Database } from "@vibeeasy/db";
import type { DatabaseScope } from "../database-scope.js";
import { R2DevelopmentDbSnapshotStore } from "../development-db-snapshots/r2-store.js";
import { DevelopmentDbSnapshotService } from "../development-db-snapshots/service.js";
import type { Env } from "../env.js";
import { getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { DevelopmentCheckpointLedger } from "../ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../ide/development-db-restore.js";
import { requireProjectOperation } from "../ide/project-operation.js";
import { SandboxDevelopmentDbImporter } from "./development-db-import.js";
import { SandboxDevelopmentDbSnapshotRuntime } from "./development-db-snapshots.js";
import { getProjectSandbox } from "./runtime.js";

/** Provider composition for Task-86 checkpoint and Task-87 restore callers. */
export function createDevelopmentDbSnapshotService(
  database: Database | DatabaseScope,
  env: Env,
) {
  return new DevelopmentDbSnapshotService(
    database,
    new SandboxDevelopmentDbSnapshotRuntime(
      (projectId) => getProjectSandbox(env, projectId),
      getRuntimeConfig(env),
    ),
    new R2DevelopmentDbSnapshotStore(env.DEVELOPMENT_DB_SNAPSHOTS),
    getQuotaPolicy(env),
    getRuntimeConfig(env),
  );
}

export function createDevelopmentDbRecovery(
  database: Database | DatabaseScope,
  env: Env,
) {
  const withSql = <T>(action: (db: Database) => Promise<T>) =>
    typeof database === "function" ? database(action) : action(database);
  return new DevelopmentDbRestoreService(
    {
      selectForRestore: (projectId, sha) =>
        requireProjectOperation(projectId).effect("durable", () =>
          withSql((db) =>
            new DevelopmentCheckpointLedger(db).selectForRestore(
              projectId,
              sha,
            ),
          ),
        ),
    },
    createDevelopmentDbSnapshotService(database, env),
    new SandboxDevelopmentDbImporter(
      (projectId) => getProjectSandbox(env, projectId),
      getRuntimeConfig(env),
    ),
  );
}
