import { SandboxBackupError, SandboxFileError } from "@cloudflare/sandbox";
import {
  SourceBackupOperationIdSchema,
  type SourceBackupReceipt,
  SourceBackupReceiptSchema,
  type SourceBackupRecord,
  SourceBackupRecordSchema,
  type SourceCapture,
  SourceCaptureSchema,
} from "../development-source-backups/record.js";
import { enrichError, VibeEasyError } from "../errors.js";

export { DirectoryBackupGateway } from "@cloudflare/sandbox";
export const SOURCE_BACKUP_STORAGE = {
  binding: "DEVELOPMENT_SOURCE_BACKUPS",
  prefix: "development-source/v1/",
} as const;
export const SOURCE_BACKUP_EXCLUSIONS = [
  "node_modules/",
  ".wrangler/",
  ".vite/",
  ".cache/",
  "dist/",
  ".data/",
  ".pnpm-store/",
  ".turbo/",
];

/** Only a completed inconsistency retirement may release the durable fence. */
export class SourceCaptureRejected extends Error {}

function key(operationId: string): string {
  return `source-backup/${SourceBackupOperationIdSchema.parse(operationId)}`;
}

/** DO storage owns RPC reconciliation; PostgreSQL owns accepted source metadata. */
export class SourceBackupReceipts {
  constructor(
    private readonly storage: Pick<
      DurableObjectStorage,
      "get" | "put" | "transaction"
    >,
  ) {}

  async inspect(operationId: string): Promise<SourceBackupReceipt | null> {
    const stored = await this.storage.get(key(operationId));
    return stored === undefined
      ? null
      : SourceBackupReceiptSchema.parse(stored);
  }

  /** Preserve the exact orphan identity before a potentially lost delete. */
  async retire(
    operationId: string,
    record: SourceBackupRecord,
    cleanup: () => Promise<void>,
  ): Promise<void> {
    const storageKey = key(operationId);
    await this.storage.put(storageKey, {
      status: "retiring",
      record: SourceBackupRecordSchema.parse(record),
    });
    await cleanup();
    await this.storage.put(storageKey, { status: "failed" });
  }

  async capture(
    operationId: string,
    backup: () => Promise<unknown>,
  ): Promise<SourceCapture> {
    const storageKey = key(operationId);
    const existing = await this.storage.transaction(async (storage) => {
      const value = await storage.get(storageKey);
      if (value !== undefined) return SourceBackupReceiptSchema.parse(value);
      await storage.put(storageKey, { status: "pending" });
      return null;
    });
    if (existing?.status === "ready")
      return { record: existing.record, commit_sha: existing.commit_sha };
    if (existing?.status === "failed")
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("source_backup_attempt_failed"),
      });
    // Pending survives restarts and lost writes. Absence of a ready record is
    // never evidence that the provider did not complete the object.
    if (existing)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("source_backup_attempt_requires_inspection"),
      });
    let capture: SourceCapture;
    try {
      capture = SourceCaptureSchema.parse(await backup());
    } catch (cause) {
      let receipt: SourceBackupReceipt | null;
      try {
        receipt = await this.inspect(operationId);
      } catch (inspection) {
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new AggregateError(
            [
              cause,
              enrichError(inspection, {
                phase: "source_backup.receipt_inspection",
              }),
            ],
            "Source backup and receipt inspection failed",
            { cause },
          ),
        });
      }
      if (!receipt || receipt.status === "retiring")
        throw new VibeEasyError("workspace.outcome_unknown", { cause });
      // These errors prove no record was returned. Abort/runtime errors remain
      // pending: the helper may still be cleaning up or the result may be lost.
      if (
        cause instanceof SourceCaptureRejected ||
        SandboxBackupError.is(cause) ||
        SandboxFileError.is(cause)
      ) {
        try {
          await this.storage.put(storageKey, { status: "failed" });
        } catch (persistence) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new AggregateError(
              [
                cause,
                enrichError(persistence, {
                  phase: "source_backup.failure_receipt",
                }),
              ],
              "Source backup rejection and receipt persistence failed",
              { cause },
            ),
          });
        }
        throw new VibeEasyError("workspace.unavailable", { cause });
      }
      throw new VibeEasyError("workspace.outcome_unknown", { cause });
    }
    try {
      await this.storage.put(storageKey, { status: "ready", ...capture });
    } catch (cause) {
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause,
        diagnostic: {
          phase: "source_backup.ready_receipt",
          reconciliation_status: "capture_returned",
        },
      });
    }
    return capture;
  }
}
