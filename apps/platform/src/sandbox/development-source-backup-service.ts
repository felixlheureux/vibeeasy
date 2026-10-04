import type { Database } from "@vibeeasy/db";
import { DevelopmentSourceBackupService } from "../development-source-backups/service.js";
import type { Env } from "../env.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { SourceBackupStore } from "./source-backup-store.js";

/** Narrow composition for source capture/receipt and immutable object verification. */
export function createCheckpointSourceCapability(db: Database, env: Env) {
  return {
    runtime: new CloudflareWorkspaceRuntime(env),
    backups: new DevelopmentSourceBackupService(db, (record, deadline) =>
      new SourceBackupStore(env.DEVELOPMENT_SOURCE_BACKUPS).verify(
        record,
        deadline,
      ),
    ),
  };
}
