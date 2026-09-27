import {
  BackupExpiredError,
  BackupNotFoundError,
  BackupRestoreError,
  type ISandbox,
} from "@cloudflare/sandbox";
import { z } from "zod";
import type { Env } from "../env.js";
import { getRuntimeConfig } from "../env.js";
import {
  TEMPLATE_BOOTSTRAP_DIR,
  type TemplateBackupRestorer,
  type WorkspaceBackupRestoreResult,
} from "./backup-port.js";
import { classifySandboxFailure } from "./errors.js";
import { PROJECT_DIR } from "./processes.js";

// Durable internal metadata only. The provider's bucket, local mode, and restore
// directory are controlled here, never by stored metadata or application callers.
const backupHandleSchema = z.strictObject({
  version: z.literal(1),
  id: z.uuid(),
});

export type WorkspaceBackupHandle = z.infer<typeof backupHandleSchema>;
export type { WorkspaceBackupRestoreResult } from "./backup-port.js";

export interface WorkspaceBackupStore extends TemplateBackupRestorer {
  create(
    sandbox: Pick<ISandbox, "createBackup">,
  ): Promise<WorkspaceBackupHandle>;
  createPreparedTemplate(
    sandbox: Pick<ISandbox, "createBackup">,
  ): Promise<WorkspaceBackupHandle>;
  restore(
    sandbox: Pick<ISandbox, "restoreBackup">,
    storedHandle: unknown,
  ): Promise<WorkspaceBackupRestoreResult>;
}

export class WorkspaceBackupStorageError extends Error {
  readonly name = "WorkspaceBackupStorageError";
  constructor(
    readonly operation: "create" | "restore",
    readonly kind: "provider_failure" | "outcome_unknown" | "restore_failed",
    cause: unknown,
  ) {
    super(`Workspace backup ${operation} ${kind}`, { cause });
  }
}

function storageError(operation: "create" | "restore", cause: unknown) {
  const kind =
    classifySandboxFailure(cause).kind === "outcome_unknown"
      ? "outcome_unknown"
      : "provider_failure";
  return new WorkspaceBackupStorageError(operation, kind, cause);
}

export class CloudflareWorkspaceBackupStore implements WorkspaceBackupStore {
  constructor(private readonly env: Env) {}

  private get localBucket(): boolean {
    return this.env.VIBEEASY_ENVIRONMENT === "local";
  }

  async create(
    sandbox: Pick<ISandbox, "createBackup">,
  ): Promise<WorkspaceBackupHandle> {
    try {
      const backup = await sandbox.createBackup({
        dir: PROJECT_DIR,
        ttl: getRuntimeConfig(this.env).backup.sandboxTtlSeconds,
        localBucket: this.localBucket,
        gitignore: false,
        excludes: ["node_modules/.vite"],
      });
      return backupHandleSchema.parse({ version: 1, id: backup.id });
    } catch (error) {
      throw storageError("create", error);
    }
  }

  async createPreparedTemplate(
    sandbox: Pick<ISandbox, "createBackup">,
  ): Promise<WorkspaceBackupHandle> {
    try {
      const backup = await sandbox.createBackup({
        dir: PROJECT_DIR,
        ttl: getRuntimeConfig(this.env).backup.sandboxTtlSeconds,
        localBucket: this.localBucket,
        gitignore: false,
        excludes: [".git", "node_modules/.vite"],
      });
      return backupHandleSchema.parse({ version: 1, id: backup.id });
    } catch (error) {
      throw storageError("create", error);
    }
  }

  async restore(
    sandbox: Pick<ISandbox, "restoreBackup">,
    storedHandle: unknown,
  ): Promise<WorkspaceBackupRestoreResult> {
    return this.restoreAt(sandbox, storedHandle, PROJECT_DIR);
  }

  async restoreTemplate(
    sandbox: Pick<ISandbox, "restoreBackup">,
    storedHandle: unknown,
  ): Promise<WorkspaceBackupRestoreResult> {
    return this.restoreAt(sandbox, storedHandle, TEMPLATE_BOOTSTRAP_DIR);
  }

  private async restoreAt(
    sandbox: Pick<ISandbox, "restoreBackup">,
    storedHandle: unknown,
    directory: typeof PROJECT_DIR | typeof TEMPLATE_BOOTSTRAP_DIR,
  ): Promise<WorkspaceBackupRestoreResult> {
    const parsed = backupHandleSchema.safeParse(storedHandle);
    if (!parsed.success) return { status: "miss", reason: "invalid" };

    try {
      const result = await sandbox.restoreBackup({
        id: parsed.data.id,
        dir: directory,
        localBucket: this.localBucket,
      });
      if (
        !result.success ||
        result.dir !== directory ||
        result.id !== parsed.data.id
      ) {
        return { status: "miss", reason: "corrupt" };
      }
      return { status: "restored" };
    } catch (error) {
      if (
        error instanceof BackupNotFoundError ||
        hasName(error, "BackupNotFoundError")
      )
        return { status: "miss", reason: "missing" };
      if (
        error instanceof BackupExpiredError ||
        hasName(error, "BackupExpiredError")
      )
        return { status: "miss", reason: "expired" };
      if (
        error instanceof BackupRestoreError ||
        hasName(error, "BackupRestoreError")
      )
        throw new WorkspaceBackupStorageError(
          "restore",
          "restore_failed",
          error,
        );
      throw storageError("restore", error);
    }
  }
}

function hasName(value: unknown, name: string): boolean {
  return value instanceof Error && value.name === name;
}
