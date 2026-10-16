import { DEFAULT_QUOTA_POLICY, PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { z } from "zod";
import type { SourceCapture } from "../development-source-backups/record.js";
import { waitForNative } from "./native-exec.js";

export { DEV_SERVER_PORT } from "@vibeeasy/config";
export const SEMANTIC_PORT = 5174;
export const PROJECT_DIR = "/workspace/project";
export const TEMPLATE_STAGING_DIR = "/workspace/.vibeeasy-template-staging";
export const LOCAL_D1_PERSIST_PATH = "/workspace/.vibeeasy/d1";
// Ephemeral verification evidence is never part of Project source or local D1.
export const VERIFICATION_DIR = "/workspace/.vibeeasy/verification";
export const PLAYWRIGHT_MODULE =
  "/opt/vibeeasy-playwright/node_modules/playwright/index.mjs";
export const SUPERVISOR = "/opt/vibeeasy-runtime/process-supervisor.mjs";
export const FILE_PIN = "/opt/vibeeasy-runtime/file-pin.mjs";
// Cleanup is part of the caller's original deadline, never an extra budget.
export const GROUP_CLEANUP_MS = 10_000;
export function executionEnvironment(extra: Record<string, string> = {}) {
  return {
    ...PROJECT_SANDBOX_POLICY.startupEnv,
    GIT_TERMINAL_PROMPT: "0",
    npm_config_store_dir: "/pnpm/store",
    VIBEEASY_D1_PERSIST_PATH: LOCAL_D1_PERSIST_PATH,
    ...extra,
  };
}
export interface CommandInput {
  argv: [string, ...string[]];
  cwd: string;
  env: Record<string, string>;
  deadlineMs: number;
  maxOutputBytes: number;
  runtimeIdentity?: string;
}
export const commandResultSchema = z.object({
  execution_id: z.uuid().optional(),
  command_status: z
    .enum(["exited", "timed_out", "cancelled", "unknown"])
    .optional(),
  local_activity: z.enum(["active", "settled", "unknown"]).optional(),
  phase: z.string().optional(),
  signal: z.string().nullable().optional(),
  exit_code: z.number().int(),
  stdout: z.string(),
  stderr: z.string(),
  timed_out: z.boolean(),
  truncated: z.boolean(),
  execution_outcome: z.enum(["completed", "unknown"]),
});
export type CommandResult = z.infer<typeof commandResultSchema>;
export const commandReplySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("not_started"),
    execution_id: z.uuid().optional(),
    reason: z.string().optional(),
  }),
  commandResultSchema.extend({ kind: z.literal("result") }),
]);
export type CommandReply = z.infer<typeof commandReplySchema>;
export const commandInspectionSchema = z.object({
  executionId: z.uuid(),
  status: z.enum(["running", "terminal", "unavailable", "saturated"]),
  commandStatus: z.string(),
  activity: z.enum(["active", "settled", "unknown"]),
  executionOutcome: z.enum(["completed", "unknown"]),
  phase: z.string().optional(),
  receiptError: z.string().nullable().optional(),
  exitCode: z.number().int().nullable(),
  signal: z.string().nullable(),
  outputFailure: z.boolean(),
  outputFailureReason: z.string().optional(),
  truncated: z.boolean(),
  stdout: z.string(),
  stderr: z.string(),
  stdoutCursor: z.number().int().safe().nonnegative(),
  stderrCursor: z.number().int().safe().nonnegative(),
  retryAfterMs: z.number().int().safe().positive().optional(),
});
export type CommandInspection = z.infer<typeof commandInspectionSchema>;
export type CommandCursor = { stdoutCursor: number; stderrCursor: number };
export type ManagedRole = "dev" | "semantic";
export interface RoleRecord {
  id: string;
  generation: string;
  pid: number;
  state: "running" | "exited";
  cwd: string;
  command: string[];
  runtimeIdentity?: string;
}
export interface RoleLogs {
  process_id: string | null;
  stdout: string;
  stderr: string;
  truncated: boolean;
  status: string;
}
/** Narrow provider port; native process handles never cross this boundary. */
export interface SandboxIo {
  runCommand(input: CommandInput): Promise<CommandReply>;
  readVerificationImage(
    path: string,
    deadlineMs: number,
  ): Promise<Uint8Array | null>;
  readSource(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<Uint8Array | null>;
  writeSource(
    path: string,
    content: Uint8Array,
    deadlineMs: number,
  ): Promise<void>;
  readFile(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<Uint8Array | null>;
  writeFile(
    path: string,
    content: Uint8Array,
    deadlineMs: number,
  ): Promise<void>;
  readArtifact(
    path: string,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<ReadableStream<Uint8Array>>;
  writeArtifact(
    path: string,
    stream: ReadableStream<Uint8Array>,
    sizeBytes: number,
    maxBytes: number,
    deadlineMs: number,
  ): Promise<void>;
  removeFile(path: string, deadlineMs: number): Promise<void>;
  mkdir(path: string, deadlineMs?: number): Promise<void>;
  clearTemplateStaging(deadlineMs: number): Promise<void>;
  promoteTemplateStaging(deadlineMs: number): Promise<{ exitCode: number }>;
  exists(path: string, deadlineMs?: number): Promise<{ exists: boolean }>;
  inspectRole(
    role: ManagedRole,
    deadlineMs?: number,
  ): Promise<RoleRecord | null>;
  startRole(role: ManagedRole, input: CommandInput): Promise<RoleRecord>;
  stopRole(
    role: ManagedRole,
    deadlineMs: number,
    expectedId?: string,
  ): Promise<boolean>;
  roleLogs(
    role: ManagedRole,
    maxBytes: number,
    deadlineMs?: number,
  ): Promise<RoleLogs>;
}
export function validateCommand(input: CommandInput) {
  if (
    (input.runtimeIdentity !== undefined &&
      !/^[a-f0-9]{64}$/.test(input.runtimeIdentity)) ||
    !Array.isArray(input.argv) ||
    !input.argv.length ||
    input.argv.some((arg) => typeof arg !== "string" || arg.includes("\0")) ||
    !input.cwd.startsWith("/") ||
    input.cwd.includes("\0") ||
    !Number.isSafeInteger(input.deadlineMs) ||
    !Number.isSafeInteger(input.maxOutputBytes) ||
    input.maxOutputBytes < 1 ||
    input.maxOutputBytes > DEFAULT_QUOTA_POLICY.workspace.maxOutputBytes ||
    Object.entries(input.env).some(
      ([key, value]) =>
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ||
        typeof value !== "string" ||
        value.includes("\0"),
    )
  )
    throw new TypeError("Invalid native command");
}
/** Trim both partial ends of a rolling UTF-8 tail, without expanding byte promises. */
export function decodeBytes(bytes: Uint8Array): string {
  let first = 0,
    end = bytes.length,
    last = end - 1;
  while (first < end && ((bytes[first] ?? 0) & 0xc0) === 0x80) first++;
  while (last >= first && ((bytes[last] ?? 0) & 0xc0) === 0x80) last--;
  if (last >= first) {
    const lead = bytes[last] ?? 0;
    const width = lead < 0x80 ? 1 : lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
    if (end - last < width) end = last;
  }
  return new TextDecoder().decode(bytes.subarray(first, end));
}
export function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
export async function boundedBytes(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (!stream) throw new Error("Native stream missing");
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const read = reader.read();
      const { done, value } = await (signal
        ? waitForNative(read, signal)
        : read);
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Native byte limit exceeded");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export const NATIVE_OPERATIONS = [
  "admitSourceContinuity",
  "sourceContinuityRequiresBaseline",
  "establishSourceContinuity",
  "checkpointContinuityPosition",
  "coverCheckpointContinuity",
  "backupSource",
  "restoreSource",
  "verifySource",
  "ensureCompute",
  "runCommand",
  "startCommand",
  "cancelCommand",
  "readSource",
  "readVerificationImage",
  "writeSource",
  "readFile",
  "writeFile",
  "readArtifact",
  "writeArtifact",
  "removeFile",
  "mkdir",
  "clearTemplateStaging",
  "promoteTemplateStaging",
  "exists",
  "startRole",
  "stopRole",
  "holdWork",
  "releaseWork",
  "fetchSemantic",
  "refreshWork",
  "retireIdleCompute",
] as const;
export type NativeOperation = (typeof NATIVE_OPERATIONS)[number];
export type { IdleRetirementOutcome } from "../ide/idle-retirement.js";

import type { IdleRetirementOutcome } from "../ide/idle-retirement.js";
export type NativeOperationResult =
  | import("./source-continuity.js").ContinuityPosition
  | SourceCapture
  | CommandReply
  | CommandInspection
  | RoleRecord
  | Response
  | ReadableStream<Uint8Array>
  | Uint8Array
  | { exists: boolean }
  | { exitCode: number }
  | { status: "available" }
  | { retirement: IdleRetirementOutcome }
  | { kind: "ownership_revoked" }
  | boolean
  | null
  | void;
