import { formatDeploymentId } from "@vibeeasy/contracts";
import { z } from "zod";
import { redactDiagnosticString } from "../errors.js";

// Matches runner.mjs's two 8 KiB tails. JSON escapes cost at most six bytes
// per retained byte; 112 KiB includes the fixed frame/event metadata margin.
const TAIL_BYTES = 8 * 1024;
export const BUILD_DIAGNOSTIC_FRAME_BYTES = 112 * 1024;
const stages = [
  "source",
  "materialize",
  "install",
  "compile",
  "collect",
] as const;
const text = z
  .string()
  .refine((value) => new TextEncoder().encode(value).length <= TAIL_BYTES);
const frameSchema = z.strictObject({
  version: z.literal(1),
  stage: z.enum(stages),
  reason: z.enum(["stage", "exit", "deadline", "output_limit", "process"]),
  exit_code: z.number().int().min(0).max(255).nullable(),
  stdout_tail: text,
  stderr_tail: text,
  stdout_bytes: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  stderr_bytes: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  truncated: z.boolean(),
});
export function parseBuildDiagnostic(bytes: Uint8Array | undefined) {
  if (!bytes || bytes.length > BUILD_DIAGNOSTIC_FRAME_BYTES) return undefined;
  try {
    const value = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    const [category, ...lines] = value.split("\n");
    const match =
      /^build_(source|materialize|install|compile|collect)_rejected$/.exec(
        category ?? "",
      );
    if (!match) return undefined;
    const result = frameSchema.safeParse(JSON.parse(lines.join("\n")));
    if (!result.success || result.data.stage !== match[1]) return undefined;
    const frame = result.data;
    const encoder = new TextEncoder();
    // Invalid UTF-8 replacement characters can expand each original byte to three.
    if (
      frame.stdout_bytes * 3 < encoder.encode(frame.stdout_tail).length ||
      frame.stderr_bytes * 3 < encoder.encode(frame.stderr_tail).length
    )
      return undefined;
    return { category, ...frame };
  } catch {
    return undefined;
  }
}

export function sanitizeFailureTail(
  text: string,
  maxBytes = TAIL_BYTES,
  secrets: readonly string[] = [],
) {
  for (const secret of secrets)
    if (secret) text = text.split(secret).join("[REDACTED]");
  // Strip CSI/OSC terminal sequences, control bytes, bidi and line framing.
  const clean = redactDiagnosticString(
    text
      // biome-ignore lint/suspicious/noControlCharactersInRegex: remove terminal OSC controls from untrusted output.
      .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\|$)/g, "")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: remove terminal CSI controls from untrusted output.
      .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
      .replace(
        // biome-ignore lint/suspicious/noControlCharactersInRegex: deliberately strip controls while preserving newlines.
        /[\x00-\x09\x0b-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,
        "",
      )
      .replace(/(?:set-cookie|cookie)\s*:[^\n]*/gi, "Cookie: [REDACTED]")
      .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[REDACTED_DATABASE_URL]"),
  );
  const bytes = new TextEncoder().encode(clean);
  // Prefix after redaction preserves masking even when redaction expands text.
  let end = Math.min(bytes.length, maxBytes);
  while (end < bytes.length && end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80)
    end--;
  return {
    text: new TextDecoder().decode(bytes.subarray(0, end)),
    truncated: end < bytes.length,
  };
}

/** Restricted Cloudflare console boundary. Never pass this derivative to Telemetry/Sentry. */
export function logBuildFailure(
  deploymentId: string,
  stage: string,
  diagnostic?: ReturnType<typeof parseBuildDiagnostic>,
  evidence: "not_read" | "read_failed" | "invalid" | "available" = diagnostic
    ? "available"
    : "not_read",
  exitCode?: number,
) {
  try {
    const stdout = sanitizeFailureTail(diagnostic?.stdout_tail ?? "");
    const stderr = sanitizeFailureTail(diagnostic?.stderr_tail ?? "");
    const event = {
      event: "deployment.build_failed",
      deployment_id: formatDeploymentId(deploymentId),
      stage: diagnostic?.stage ?? stage,
      diagnostic_status: evidence,
      ...((diagnostic?.exit_code ?? exitCode) == null
        ? {}
        : { exit_code: diagnostic?.exit_code ?? exitCode }),
      ...(diagnostic
        ? {
            reason: diagnostic.reason,
            stdout_bytes: diagnostic.stdout_bytes,
            stderr_bytes: diagnostic.stderr_bytes,
          }
        : {}),
      stdout_tail: stdout.text,
      stderr_tail: stderr.text,
      truncated:
        (diagnostic?.truncated ?? false) ||
        stdout.truncated ||
        stderr.truncated,
    };
    if (
      new TextEncoder().encode(JSON.stringify(event)).length <=
      BUILD_DIAGNOSTIC_FRAME_BYTES
    )
      console.error(event);
  } catch {
    // Diagnostic parsing/redaction/logger failure cannot replace the primary error.
  }
}
