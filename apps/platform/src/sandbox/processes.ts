import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";
import {
  type CommandResult,
  commandReplySchema,
  executionEnvironment,
  GROUP_CLEANUP_MS,
  LOCAL_D1_PERSIST_PATH,
  PROJECT_DIR,
  type RoleRecord,
  type SandboxIo,
} from "./native-io.js";

export { LOCAL_D1_PERSIST_PATH, PROJECT_DIR } from "./native-io.js";
export const DEV_SERVER_ARGV = [
  "pnpm",
  "dev",
  "--host",
  "0.0.0.0",
  "--port",
  "5173",
] as const;
export { DEV_SERVER_PORT } from "./native-io.js";

import { DEV_SERVER_PORT } from "./native-io.js";
export const DEV_SERVER_READY_TIMEOUT_MS =
  DEFAULT_RUNTIME_CONFIG.workspace.devServerReadyTimeoutMs;
export const MAX_OUTPUT_BYTES = DEFAULT_QUOTA_POLICY.workspace.maxOutputBytes;
const STARTUP_EVIDENCE_BYTES = 4096;
export interface DevServerStartupEvidence {
  failure:
    | "early_exit"
    | "readiness_timeout"
    | "wait_aborted"
    | "provider_wait_failure";
  processState: RoleRecord["state"] | "unknown";
  exitCode?: number;
  stdout: string;
  stderr: string;
  outputTruncated: boolean;
  outputCategory:
    | "module_missing"
    | "port_in_use"
    | "memory"
    | "syntax"
    | "other_output"
    | "no_output";
  outputBytes: number;
  statusInspection: "ok" | "failed";
  outputInspection: "ok" | "failed";
  cleanup: "ok" | "failed";
  durationMs: number;
}

// Raw generated-application output is private, ephemeral data. It must not be
// attached to public error details or structured telemetry.
const startupEvidence = new WeakMap<Error, DevServerStartupEvidence>();
export function getDevServerStartupEvidence(error: Error) {
  return startupEvidence.get(error);
}

/** Internal, transient launch inputs. Never a public result or prepared marker. */
export interface WorkingAppAuth {
  secret: string;
  origin: string;
  identity: string;
  verifier?: string;
}
export type ExecResult = CommandResult;

/** Exit status/output are authoritative only after all owned work has settled. */
export function requireCommandCompletion(
  result: ExecResult,
): asserts result is ExecResult & {
  execution_outcome: "completed";
  timed_out: false;
} {
  if (result.execution_outcome !== "completed" || result.timed_out)
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("command_completion_unknown"),
    });
}

export interface SandboxLogs {
  process_id: string | null;
  stdout: string;
  stderr: string;
  truncated: boolean;
  status: string;
}

export async function runCommand(
  sandbox: Pick<SandboxIo, "runCommand">,
  argv: [string, ...string[]],
  options?: {
    cwd?: string | undefined;
    env?: Record<string, string> | undefined;
    timeoutMs?: number | undefined;
    deadline?: IOperationDeadline | undefined;
    maxOutputBytes?: number | undefined;
  },
): Promise<ExecResult> {
  const deadlineMs = Math.min(
    options?.deadline?.deadlineMs ?? Infinity,
    Date.now() +
      (options?.timeoutMs ?? DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs),
  );
  if (deadlineMs <= Date.now())
    throw new VibeEasyError("execution.outcome_unknown", {
      cause: new Error("command_deadline_exhausted_before_launch"),
    });
  try {
    const reply = commandReplySchema.parse(
      await sandbox.runCommand({
        argv,
        cwd: options?.cwd ?? PROJECT_DIR,
        env: executionEnvironment(options?.env),
        deadlineMs,
        maxOutputBytes: options?.maxOutputBytes ?? MAX_OUTPUT_BYTES,
      }),
    );
    if (reply.kind === "not_started")
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("command_not_started"),
      });
    return {
      exit_code: reply.exit_code,
      stdout: reply.stdout,
      stderr: reply.stderr,
      truncated: reply.truncated,
      timed_out: reply.timed_out || Boolean(options?.deadline?.isExpired()),
      execution_outcome:
        reply.timed_out || options?.deadline?.isExpired()
          ? "unknown"
          : reply.execution_outcome,
    };
  } catch (error) {
    if (error instanceof VibeEasyError) throw error;
    throw new VibeEasyError("execution.outcome_unknown", { cause: error });
  }
}

export async function findDevServerProcess(
  sandbox: Pick<SandboxIo, "inspectRole">,
  deadlineMs?: number,
): Promise<RoleRecord | null> {
  const role = await sandbox.inspectRole("dev", deadlineMs);
  if (role?.state !== "running") return null;
  if (
    role.cwd !== PROJECT_DIR ||
    role.command.join("\0") !== DEV_SERVER_ARGV.join("\0")
  )
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause: new Error("dev_role_identity_mismatch"),
    });
  return role;
}

/** Actual application response on the configured port, inside the bounded native command path. */
export async function waitForRolePort(
  sandbox: SandboxIo,
  role: "dev" | "semantic",
  port: number,
  deadlineMs: number,
): Promise<void> {
  for (;;) {
    const process = await sandbox.inspectRole(role, deadlineMs);
    if (process?.state !== "running")
      throw new Error("managed_role_exited_before_ready");
    const remaining = deadlineMs - Date.now();
    if (remaining <= 0) throw new Error("managed_role_readiness_timeout");
    const probe = await runCommand(
      sandbox,
      [
        "curl",
        "--silent",
        "--max-time",
        "1",
        "--output",
        "/dev/null",
        "--write-out",
        "%{http_code}",
        `http://127.0.0.1:${port}/`,
      ],
      {
        cwd: "/workspace",
        // Include native admission/supervision overhead, not only curl's 1s.
        // Keep every probe inside the original role-readiness deadline.
        timeoutMs: Math.min(remaining, 10_000),
        maxOutputBytes: 16,
      },
    );
    requireCommandCompletion(probe);
    if (
      !probe.truncated &&
      probe.exit_code === 0 &&
      /^[234]\d{2}$/.test(probe.stdout)
    )
      return;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(50, Math.max(0, deadlineMs - Date.now()))),
    );
  }
}

export async function startDevServer(
  sandbox: SandboxIo,
  options?: {
    timeoutMs?: number | undefined;
    dashboardOrigin?: string | undefined;
    auth?: WorkingAppAuth;
  },
): Promise<{ processId: string; port: number }> {
  const started = Date.now();
  const deadlineMs =
    started + (options?.timeoutMs ?? DEV_SERVER_READY_TIMEOUT_MS);
  let process: RoleRecord;
  try {
    process = await sandbox.startRole("dev", {
      argv: [...DEV_SERVER_ARGV],
      cwd: PROJECT_DIR,
      env: executionEnvironment({
        NODE_ENV: "development",
        PORT: String(DEV_SERVER_PORT),
        VIBEEASY_D1_PERSIST_PATH: LOCAL_D1_PERSIST_PATH,
        ...(options?.auth
          ? {
              BETTER_AUTH_SECRET: options.auth.secret,
              VIBEEASY_APP_ORIGIN: options.auth.origin,
              ...(options.auth.verifier
                ? { VIBEEASY_INTERNAL_ACCOUNTS: options.auth.verifier }
                : {}),
            }
          : {}),
        ...(options?.dashboardOrigin
          ? { VIBEEASY_DASHBOARD_ORIGIN: options.dashboardOrigin }
          : {}),
      }),
      deadlineMs,
      maxOutputBytes: MAX_OUTPUT_BYTES,
      runtimeIdentity: options?.auth?.identity,
    });
  } catch (cause) {
    // No returned identity means startup ownership is uncertain. Retain it for
    // inspection; never stop a role merely because launch acknowledgement failed.
    throw new VibeEasyError("workspace.outcome_unknown", { cause });
  }
  try {
    await waitForRolePort(
      sandbox,
      "dev",
      DEV_SERVER_PORT,
      deadlineMs -
        Math.min(GROUP_CLEANUP_MS, Math.floor((deadlineMs - started) / 4)),
    );
    return { processId: process.id, port: DEV_SERVER_PORT };
  } catch (cause) {
    const evidence: DevServerStartupEvidence = {
      failure:
        cause instanceof Error &&
        cause.message === "managed_role_exited_before_ready"
          ? "early_exit"
          : cause instanceof Error &&
              cause.message === "managed_role_readiness_timeout"
            ? "readiness_timeout"
            : "provider_wait_failure",
      processState: "unknown",
      stdout: "",
      stderr: "",
      outputTruncated: false,
      outputCategory: "no_output",
      outputBytes: 0,
      statusInspection: "failed",
      outputInspection: "failed",
      cleanup: "failed",
      durationMs: Date.now() - started,
    };
    try {
      if (Date.now() >= deadlineMs)
        throw new Error("startup_evidence_deadline_exhausted");
      const state = await sandbox.inspectRole(
        "dev",
        Math.min(deadlineMs, Date.now() + 1000),
      );
      if (state) {
        evidence.processState = state.state;
        evidence.statusInspection = "ok";
      }
    } catch {}
    try {
      if (Date.now() >= deadlineMs)
        throw new Error("startup_evidence_deadline_exhausted");
      const logs = await sandbox.roleLogs(
        "dev",
        STARTUP_EVIDENCE_BYTES,
        Math.min(deadlineMs, Date.now() + 1000),
      );
      evidence.stdout = logs.stdout;
      evidence.stderr = logs.stderr;
      evidence.outputTruncated = logs.truncated;
      evidence.outputInspection = "ok";
      evidence.outputBytes = new TextEncoder().encode(
        logs.stdout + logs.stderr,
      ).length;
      const sample = logs.stdout + logs.stderr;
      evidence.outputCategory = /ERR_MODULE_NOT_FOUND|Cannot find module/.test(
        sample,
      )
        ? "module_missing"
        : /EADDRINUSE/.test(sample)
          ? "port_in_use"
          : /ENOMEM|out of memory/i.test(sample)
            ? "memory"
            : /SyntaxError/.test(sample)
              ? "syntax"
              : evidence.outputBytes
                ? "other_output"
                : "no_output";
    } catch {}
    // Never grant cleanup a fresh readiness budget after the original deadline.
    if (Date.now() < deadlineMs) {
      try {
        await sandbox.stopRole("dev", deadlineMs, process.id);
        evidence.cleanup = "ok";
      } catch {}
    }
    const known =
      evidence.processState === "exited" || evidence.cleanup === "ok";
    const error = new VibeEasyError(
      known &&
        !(
          cause instanceof VibeEasyError &&
          (cause.code === "workspace.outcome_unknown" ||
            cause.code === "execution.outcome_unknown")
        )
        ? "workspace.unavailable"
        : "workspace.outcome_unknown",
      {
        cause,
        diagnostic: {
          provider_failure_kind: evidence.failure,
          process_state: evidence.processState,
          startup_status_inspection: evidence.statusInspection,
          startup_output_inspection: evidence.outputInspection,
          startup_output_truncated: evidence.outputTruncated ? "yes" : "no",
          startup_cleanup: evidence.cleanup,
          startup_output_category: evidence.outputCategory,
          startup_output_bytes: evidence.outputBytes,
          phase_duration_ms: evidence.durationMs,
        },
      },
    );
    startupEvidence.set(error, evidence);
    throw error;
  }
}

export async function getDevServerLogs(
  sandbox: SandboxIo,
  maxOutputBytes = MAX_OUTPUT_BYTES,
): Promise<SandboxLogs> {
  try {
    return await sandbox.roleLogs("dev", maxOutputBytes);
  } catch {
    return {
      process_id: null,
      stdout: "",
      stderr: "",
      truncated: false,
      status: "read_error",
    };
  }
}
export async function stopDevServer(sandbox: SandboxIo): Promise<void> {
  await sandbox.stopRole("dev", Date.now() + DEV_SERVER_READY_TIMEOUT_MS);
}
export async function quiesceDevServer(
  sandbox: SandboxIo,
  timeoutMs = DEV_SERVER_READY_TIMEOUT_MS,
): Promise<boolean> {
  const deadlineMs = Date.now() + timeoutMs;
  let phase = "checkpoint.dev_inspection";
  try {
    const running = await findDevServerProcess(sandbox, deadlineMs);
    if (!running) return false;
    phase = "checkpoint.dev_shutdown";
    await sandbox.stopRole("dev", deadlineMs, running.id);
    phase = "checkpoint.dev_confirmation";
    if (await findDevServerProcess(sandbox, deadlineMs))
      throw new Error("checkpoint_dev_server_still_running");
    return true;
  } catch (cause) {
    throw new VibeEasyError("workspace.outcome_unknown", {
      cause,
      diagnostic: { phase },
    });
  }
}
