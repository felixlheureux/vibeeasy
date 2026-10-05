import { createHash } from "node:crypto";
import { z } from "zod";
import { migrationFailure } from "./migration-errors.js";

// Fixed correctness bounds shared with immutable runner tooling (passed over RPC).
export const MIGRATION_LIMITS = Object.freeze({
  count: 256,
  fileBytes: 256 * 1024,
  totalBytes: 1024 * 1024,
});
export const MigrationFileSchema = z.strictObject({
  name: z.string().regex(/^\d{4}_[a-z0-9_]+\.sql$/),
  sql: z.string(),
});
export type MigrationFile = z.infer<typeof MigrationFileSchema>;
export interface MigrationManifestEntry {
  name: string;
  sha256: string;
  sizeBytes: number;
}
export interface MigrationBundle {
  files: MigrationFile[];
  manifest: MigrationManifestEntry[];
  sha256: string;
}
export function migrationBundle(input: unknown): MigrationBundle {
  const parsed = z
    .array(MigrationFileSchema)
    .max(MIGRATION_LIMITS.count)
    .safeParse(input);
  if (!parsed.success) throw migrationFailure("migration_bundle_invalid");
  const files = parsed.data.sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  const sequences = new Set<string>();
  let bytes = 0;
  const manifest = files.map((file) => {
    const sequence = file.name.slice(0, 4);
    const sizeBytes = Buffer.byteLength(file.sql);
    bytes += sizeBytes;
    if (
      sequences.has(sequence) ||
      sizeBytes === 0 ||
      sizeBytes > MIGRATION_LIMITS.fileBytes ||
      bytes > MIGRATION_LIMITS.totalBytes ||
      file.sql.includes("\0")
    )
      throw migrationFailure("migration_bundle_bounds");
    sequences.add(sequence);
    return {
      name: file.name,
      sha256: createHash("sha256").update(file.sql).digest("hex"),
      sizeBytes,
    };
  });
  return {
    files,
    manifest,
    sha256: createHash("sha256").update(JSON.stringify(manifest)).digest("hex"),
  };
}
