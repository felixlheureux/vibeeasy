import { SandboxBackupError, SandboxFileError } from "@cloudflare/sandbox";
import { z } from "zod";
import {
  SourceBackupOperationIdSchema,
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../development-source-backups/record.js";
import { VibeEasyError } from "../errors.js";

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
];

const receiptSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("pending") }),
  z.strictObject({ status: z.literal("failed") }),
  z.strictObject({
    status: z.literal("ready"),
    record: SourceBackupRecordSchema,
  }),
]);
export type SourceBackupReceipt = z.infer<typeof receiptSchema>;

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
    return stored === undefined ? null : receiptSchema.parse(stored);
  }

  async capture(
    operationId: string,
    backup: () => Promise<unknown>,
  ): Promise<SourceBackupRecord> {
    const storageKey = key(operationId);
    const existing = await this.storage.transaction(async (storage) => {
      const value = await storage.get(storageKey);
      if (value !== undefined) return receiptSchema.parse(value);
      await storage.put(storageKey, { status: "pending" });
      return null;
    });
    if (existing?.status === "ready") return existing.record;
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
    let record: SourceBackupRecord;
    try {
      record = SourceBackupRecordSchema.parse(await backup());
    } catch (cause) {
      // These errors prove no record was returned. Abort/runtime errors remain
      // pending: the helper may still be cleaning up or the result may be lost.
      if (SandboxBackupError.is(cause) || SandboxFileError.is(cause)) {
        await this.storage.put(storageKey, { status: "failed" });
        throw new VibeEasyError("workspace.unavailable", { cause });
      }
      throw new VibeEasyError("workspace.outcome_unknown", { cause });
    }
    try {
      await this.storage.put(storageKey, { status: "ready", record });
    } catch (cause) {
      throw new VibeEasyError("workspace.outcome_unknown", { cause });
    }
    return record;
  }
}
