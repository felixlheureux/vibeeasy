import { createDatabaseScope, type DatabaseScope } from "../database-scope.js";
import { SourceRevisionLedger } from "../development-source/ledger.js";
import { R2SourceRevisionStore } from "../development-source/r2-store.js";
import { BackgroundSourceSaveService } from "../development-source/save-service.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { getProjectSandbox } from "./runtime.js";

/** Each ledger call opens and closes its own connected PostgreSQL scope. */
export function createBackgroundSourceSaveService(
  env: Env,
  projectId: string,
  withDatabase: DatabaseScope = createDatabaseScope(env),
) {
  const scoped = {
    saveState: (...args: Parameters<SourceRevisionLedger["saveState"]>) =>
      withDatabase((db) => new SourceRevisionLedger(db).saveState(...args)),
    advanceWriterEpoch: (
      ...args: Parameters<SourceRevisionLedger["advanceWriterEpoch"]>
    ) =>
      withDatabase((db) =>
        new SourceRevisionLedger(db).advanceWriterEpoch(...args),
      ),
    claim: (...args: Parameters<SourceRevisionLedger["claim"]>) =>
      withDatabase((db) => new SourceRevisionLedger(db).claim(...args)),
    inspect: (...args: Parameters<SourceRevisionLedger["inspect"]>) =>
      withDatabase((db) => new SourceRevisionLedger(db).inspect(...args)),
    stageManifest: (
      ...args: Parameters<SourceRevisionLedger["stageManifest"]>
    ) =>
      withDatabase((db) => new SourceRevisionLedger(db).stageManifest(...args)),
    publish: (...args: Parameters<SourceRevisionLedger["publish"]>) =>
      withDatabase((db) => new SourceRevisionLedger(db).publish(...args)),
    completeNoChange: (
      ...args: Parameters<SourceRevisionLedger["completeNoChange"]>
    ) =>
      withDatabase((db) =>
        new SourceRevisionLedger(db).completeNoChange(...args),
      ),
  };
  return new BackgroundSourceSaveService(
    scoped,
    new R2SourceRevisionStore(
      env.DEVELOPMENT_SOURCE_BACKUPS,
      getQuotaPolicy(env).workspace,
    ),
    getProjectSandbox(env, projectId),
    Date.now() + getRuntimeConfig(env).operations.defaultOperationTimeoutMs,
  );
}
