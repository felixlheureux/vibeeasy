import { z } from "zod";

export const SourceBackupOperationIdSchema = z.uuid().regex(/^[0-9a-f-]+$/);

/** Internal provider integrity metadata, never a public source selector. */
export const SourceBackupRecordSchema = z.strictObject({
  id: SourceBackupOperationIdSchema,
  dir: z.literal("/workspace/project"),
  size: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  format: z.literal("tar+zstd/1"),
});
export type SourceBackupRecord = z.infer<typeof SourceBackupRecordSchema>;
