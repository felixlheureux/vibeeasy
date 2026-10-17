import { z } from "zod";

// Private image wire shapes. Zod's object default strips unknown fields, as
// the previous entry decoders did. Domain/source checks remain in the runners.
const nonnegative = z.int().min(0);
const positive = z.int().positive();
export const migrationLimitsSchema = z.object({
  count: nonnegative,
  fileBytes: nonnegative,
  totalBytes: nonnegative,
});
export type MigrationLimits = z.infer<typeof migrationLimitsSchema>;
export const migrationFileSchema = z.object({
  name: z.string(),
  sql: z.string(),
});
export type MigrationFile = z.infer<typeof migrationFileSchema>;
const deadlineMs = nonnegative;
export const migrationInputSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("read"),
    sha: z.string(),
    limits: migrationLimitsSchema,
    deadlineMs,
  }),
  z.object({
    action: z.literal("ledger"),
    databaseId: z.string(),
    limit: nonnegative,
    deadlineMs,
  }),
  z.object({
    action: z.literal("apply"),
    databaseId: z.string(),
    files: z.array(migrationFileSchema),
    deadlineMs,
  }),
]);
export type MigrationInput = z.infer<typeof migrationInputSchema>;
export const buildInputSchema = z.object({
  sha: z.string().regex(/^[0-9a-f]{40}$/),
  publicUrl: z.string(),
  deadlineMs: positive,
  limits: z.object({
    maxBuildFileBytes: positive,
    maxBuildArtifactBytes: positive,
    maxBuildFiles: positive,
  }),
  migrationLimits: z.object({
    count: positive,
    fileBytes: positive,
    totalBytes: positive,
  }),
  databaseRequired: z.boolean(),
  maxOutputBytes: positive,
  offline: z.boolean(),
});
export type BuildInput = z.infer<typeof buildInputSchema>;
