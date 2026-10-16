import type { Database } from "@vibeeasy/db";
import type { DatabaseScope } from "../database-scope.js";
import {
  DevelopmentSourceBackupService,
  sourceBackupRecord,
} from "../development-source-backups/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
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

export function createScopedCheckpointSourceCapability(
  withDatabase: DatabaseScope,
  env: Env,
) {
  const store = new SourceBackupStore(env.DEVELOPMENT_SOURCE_BACKUPS);
  return {
    runtime: new CloudflareWorkspaceRuntime(env),
    backups: {
      get: (projectId: string, operationId: string) =>
        withDatabase((db) =>
          new DevelopmentSourceBackupService(db).get(projectId, operationId),
        ),
      register: (
        projectId: string,
        operationId: string,
        sha: string,
        record: Parameters<DevelopmentSourceBackupService["register"]>[3],
        userId?: string,
      ) =>
        withDatabase((db) =>
          new DevelopmentSourceBackupService(db).register(
            projectId,
            operationId,
            sha,
            record,
            userId,
          ),
        ),
      verify: async (
        projectId: string,
        operationId: string,
        sha: string,
        deadline?: Parameters<DevelopmentSourceBackupService["verify"]>[3],
      ) => {
        deadline?.ensureHeadroom();
        const row = await withDatabase((db) =>
          new DevelopmentSourceBackupService(db).get(projectId, operationId),
        );
        if (
          !row ||
          row.gitCommitSha !== sha ||
          !deadline ||
          !(await store.verify(sourceBackupRecord(row), deadline))
        )
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("source_backup_object_unverified"),
          });
      },
    },
  };
}
