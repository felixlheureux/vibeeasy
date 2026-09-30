import type { Database } from "@vibeeasy/db";
import { R2DevelopmentDbSnapshotStore } from "../development-db-snapshots/r2-store.js";
import { DevelopmentDbSnapshotService } from "../development-db-snapshots/service.js";
import type { Env } from "../env.js";
import { getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { DevelopmentCheckpointLedger } from "../ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../ide/development-db-restore.js";
import { SandboxDevelopmentDbImporter } from "./development-db-import.js";
import { SandboxDevelopmentDbSnapshotRuntime } from "./development-db-snapshots.js";
import { getSandboxInstance } from "./runtime.js";

/** Provider composition for Task-86 checkpoint and Task-87 restore callers. */
export function createDevelopmentDbSnapshotService(db: Database, env: Env) {
  return new DevelopmentDbSnapshotService(
    db,
    new SandboxDevelopmentDbSnapshotRuntime(
      (projectId) => getSandboxInstance(env, projectId),
      getRuntimeConfig(env),
    ),
    new R2DevelopmentDbSnapshotStore(env.DEVELOPMENT_DB_SNAPSHOTS),
    getQuotaPolicy(env),
    getRuntimeConfig(env),
  );
}

export function createDevelopmentDbRecovery(db: Database, env: Env) {
  return new DevelopmentDbRestoreService(
    new DevelopmentCheckpointLedger(db),
    createDevelopmentDbSnapshotService(db, env),
    new SandboxDevelopmentDbImporter(
      (projectId) => getSandboxInstance(env, projectId),
      getRuntimeConfig(env),
    ),
  );
}
