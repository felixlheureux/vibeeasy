import { z } from "zod";
import {
  diagnosticData,
  enrichError,
  privateDiagnosticText,
} from "../errors.js";
import { trackNativeWork } from "./native-admission.js";
import { execNative, waitForNative } from "./native-exec.js";
import {
  boundedBytes,
  type CommandInspection,
  type CommandReply,
  commandInspectionSchema,
  commandReplySchema,
  decodeBytes,
  executionEnvironment,
  fromBase64,
  type RoleRecord,
  SUPERVISOR,
} from "./native-io.js";

export const roleSchema = z.object({
  token: z.uuid(),
  generation: z.uuid(),
  role: z.enum(["dev", "semantic"]),
  pid: z.number().int().positive(),
  state: z.enum(["running", "exited"]),
  cwd: z.string(),
  argv: z.array(z.string()),
  runtimeIdentity: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
export function roleRecord(
  value: unknown,
  expectedRole?: "dev" | "semantic",
): RoleRecord {
  const record = roleSchema.parse(value);
  if (expectedRole !== undefined && record.role !== expectedRole)
    throw new Error("Managed role identity mismatch");
  return {
    id: record.token,
    generation: record.generation,
    pid: record.pid,
    state: record.state,
    cwd: record.cwd,
    command: record.argv,
    ...(record.runtimeIdentity
      ? { runtimeIdentity: record.runtimeIdentity }
      : {}),
  };
}
export function commandReply(value: unknown, maxBytes: number): CommandReply {
  const result = commandReplySchema.parse(value);
  if (result.kind === "not_started") return result;
  const stdout = fromBase64(result.stdout),
    stderr = fromBase64(result.stderr);
  if (stdout.length + stderr.length > maxBytes)
    throw new Error("Supervisor byte limit exceeded");
  return {
    ...result,
    stdout: decodeBytes(stdout),
    stderr: decodeBytes(stderr),
  };
}
export function commandInspection(
  value: unknown,
  maxBytes: number,
): CommandInspection {
  const result = commandInspectionSchema.parse(value);
  const stdout = fromBase64(result.stdout);
  const stderr = fromBase64(result.stderr);
  if (
    stdout.length + stderr.length > 65536 ||
    result.stdoutCursor > maxBytes ||
    result.stderrCursor > maxBytes
  )
    throw new Error("Native inspection byte limit exceeded");
  return {
    ...result,
    stdout: decodeBytes(stdout),
    stderr: decodeBytes(stderr),
  };
}
/** Drain both native pipes once; the supervisor bounds customer output before RPC. */
export async function supervisedJson(
  container: Pick<Container, "exec">,
  mode: string,
  input: object,
  deadlineMs: number,
  maxBytes: number,
  parentSignal?: AbortSignal,
): Promise<unknown> {
  return withNativeDeadline(
    deadlineMs,
    async (signal) => {
      const cleanup = new AbortController();
      const operation = AbortSignal.any([signal, cleanup.signal]);
      // Auth material never enters command lines or durable role records. Only
      // the managed dev child receives it as env; launch helpers use bounded pipes.
      const launch = input as { env?: Record<string, string>; role?: string };
      const foregroundInput = mode === "foreground";
      const secret =
        mode === "start" && launch.role === "dev"
          ? launch.env?.BETTER_AUTH_SECRET
          : undefined;
      const serialized = secret
        ? { ...input, env: { ...launch.env }, authSecretFromStdin: true }
        : input;
      if (secret) delete (serialized as typeof launch).env?.BETTER_AUTH_SECRET;
      let phase = "native.supervisor.launch";
      try {
        const process = await execNative(
          container,
          [
            "node",
            SUPERVISOR,
            mode,
            ...(foregroundInput ? [] : [JSON.stringify(serialized)]),
          ],
          {
            cwd: "/workspace",
            env: executionEnvironment(),
            ...(secret || foregroundInput ? { stdin: "pipe" as const } : {}),
            signal: operation,
          },
        );
        try {
          phase = "native.supervisor.read";
          if (secret || foregroundInput) {
            if (!process.stdin) throw new Error("Native auth pipe missing");
            const writer = process.stdin.getWriter();
            try {
              await waitForNative(
                writer.write(
                  new TextEncoder().encode(
                    secret ?? JSON.stringify(serialized),
                  ),
                ),
                operation,
              );
              await waitForNative(writer.close(), operation);
            } finally {
              void writer.abort().catch(() => {});
              writer.releaseLock();
            }
          }
          const [stdout, stderr, code] = await Promise.all([
            boundedBytes(process.stdout, maxBytes, operation),
            boundedBytes(process.stderr, 4096, operation),
            waitForNative(process.exitCode, operation),
          ]);
          if (code !== 0) {
            const reason = privateDiagnosticText(
              secret
                ? new TextDecoder()
                    .decode(stderr)
                    .split(secret)
                    .join("[REDACTED]")
                : new TextDecoder().decode(stderr),
              4096,
            ).text;
            throw Object.assign(
              new Error(
                `Native supervision failed (exit ${code}): ${reason || "no stderr"}`,
              ),
              {
                exit_code: code,
                phase: "native.supervisor.exit",
              },
            );
          }
          phase = "native.supervisor.parse";
          return JSON.parse(new TextDecoder().decode(stdout));
        } finally {
          // Cancel sibling drains on failure; execNative shields an exited handle.
          cleanup.abort();
        }
      } catch (error) {
        throw enrichError(error, {
          phase:
            typeof diagnosticData(error, "phase") === "string"
              ? (diagnosticData(error, "phase") as string)
              : phase,
        });
      }
    },
    parentSignal,
  );
}
/** Signal is DO-local. Remote callers supply their original absolute deadline. */
export async function withNativeDeadline<T>(
  deadlineMs: number,
  work: (signal: AbortSignal) => Promise<T>,
  parentSignal?: AbortSignal,
): Promise<T> {
  const remaining = deadlineMs - Date.now();
  if (!Number.isSafeInteger(deadlineMs) || remaining <= 0)
    throw new Error("Native deadline exhausted");
  const controller = new AbortController();
  let rejectAbort: (reason: unknown) => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const abort = () => {
    controller.abort(parentSignal?.reason);
    rejectAbort(
      parentSignal?.reason ?? new Error("Native observer disconnected"),
    );
  };
  if (parentSignal?.aborted) abort();
  else parentSignal?.addEventListener("abort", abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("Native outcome unknown after deadline"));
      }, remaining);
    });
    return await Promise.race([
      trackNativeWork(work(controller.signal)),
      expired,
      ...(parentSignal ? [aborted] : []),
    ]);
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener("abort", abort);
  }
}
