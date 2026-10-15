import { z } from "zod";

// Four selected process failures, no free text. Includes JSON framing margin.
export const MIGRATION_DIAGNOSTIC_BYTES = 4096;
const nullableInteger = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .nullable();
const frame = z.strictObject({
  phase: z.enum(["input", "source", "compatibility", "cli", "cleanup"]),
  reason: z.enum(["rejected", "sqlite", "spawn", "exit", "parse", "io"]),
  code: z
    .string()
    .regex(/^(?:E[A-Z0-9_]{1,40}|ERR_[A-Z0-9_]{1,40})$/)
    .nullable(),
  sqlite_code: nullableInteger,
  provider_code: nullableInteger,
  status: z.number().int().min(100).max(599).nullable(),
  exit_code: z.number().int().min(0).max(255).nullable(),
  signal: z
    .string()
    .regex(/^SIG[A-Z0-9]{1,12}$/)
    .nullable(),
});
const schema = z.strictObject({
  version: z.literal(1),
  failures: z.array(frame).min(1).max(4),
});
const reasons = {
  rejected: "Migration runner rejected its input or source",
  sqlite: "SQLite rejected production migration compatibility",
  spawn: "Migration child process could not complete",
  exit: "Official migration CLI exited unsuccessfully",
  parse: "Official migration CLI returned malformed JSON",
  io: "Migration tooling filesystem operation failed",
};
export function migrationDiagnostic(bytes: Uint8Array): Error {
  if (bytes.byteLength > MIGRATION_DIAGNOSTIC_BYTES)
    throw new Error("Migration diagnostic byte limit exceeded");
  let input: unknown;
  try {
    input = JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
    );
  } catch {
    // JSON parser messages may echo SQL from malformed output.
    throw new Error("Migration diagnostic frame is malformed or missing");
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error("Migration diagnostic frame is invalid");
  const failures = parsed.data.failures.map((item) =>
    Object.assign(
      new Error(
        `${reasons[item.reason]}${item.signal ? ` (${item.signal})` : ""}`,
      ),
      {
        phase: `migration.${item.phase}`,
        ...(item.code === null &&
        item.provider_code === null &&
        item.sqlite_code === null
          ? {}
          : { code: item.code ?? item.provider_code ?? item.sqlite_code }),
        ...(item.status === null ? {} : { status: item.status }),
        ...(item.sqlite_code === null ? {} : { errno: item.sqlite_code }),
        ...(item.exit_code === null ? {} : { exit_code: item.exit_code }),
      },
    ),
  );
  const first = failures[0];
  if (!first) throw new Error("Migration diagnostic frame has no failure");
  return failures.length === 1
    ? first
    : new AggregateError(failures, "Migration tooling and cleanup failed", {
        cause: failures[0],
      });
}
