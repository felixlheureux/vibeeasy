import type { ISandbox, ProcessStatus } from "@cloudflare/sandbox";
import {
  ProcessAbortedError,
  ProcessExitedBeforeReadyError,
  ProcessReadyTimeoutError,
  ProcessWaitTimeoutError,
} from "@cloudflare/sandbox/errors";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "./deadlines.js";

export const PROJECT_DIR = "/workspace/project";
export const LOCAL_D1_PERSIST_PATH = "/workspace/.vibeeasy/d1";
export const DEV_SERVER_ARGV = [
  "pnpm",
  "dev",
  "--host",
  "0.0.0.0",
  "--port",
  "5173",
] as const;
export const DEV_SERVER_PORT = 5173;
export const DEV_SERVER_READY_TIMEOUT_MS =
  DEFAULT_RUNTIME_CONFIG.workspace.devServerReadyTimeoutMs;
export const MAX_OUTPUT_BYTES = DEFAULT_QUOTA_POLICY.workspace.maxOutputBytes; // 1 MB bounded output
const STARTUP_EVIDENCE_BYTES = 4096;
const STARTUP_EVIDENCE_TIMEOUT_MS = 1000;

export interface DevServerStartupEvidence {
  failure:
    | "early_exit"
    | "readiness_timeout"
    | "wait_aborted"
    | "provider_wait_failure";
  processState: ProcessStatus["state"] | "unknown";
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

export interface ExecResult {
  exit_code: number;
  stdout: string;
  stderr: string;
  timed_out: boolean;
  truncated: boolean;
}

export interface SandboxLogs {
  process_id: string | null;
  stdout: string;
  stderr: string;
  truncated: boolean;
  status: string;
}

/**
 * Execute an argv command with distinct remote process timeout vs local output wait timeout.
 */
export async function runCommand(
  sandbox: ISandbox,
  argv: [string, ...string[]],
  options?: {
    cwd?: string | undefined;
    env?: Record<string, string> | undefined;
    timeoutMs?: number | undefined;
    deadline?: IOperationDeadline | undefined;
    maxOutputBytes?: number | undefined;
    onRunningProcessProbe?:
      | { afterMs: number; inspect: (pid: number) => Promise<void> }
      | undefined;
  },
): Promise<ExecResult> {
  const processTimeout =
    options?.timeoutMs ?? DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs;
  const execOpts: {
    cwd: string;
    timeout: number;
    env: Record<string, string>;
  } = {
    cwd: options?.cwd || PROJECT_DIR,
    timeout: processTimeout,
    env: {
      GIT_TERMINAL_PROMPT: "0",
      ...(options?.env || {}),
    },
  };

  const proc = await sandbox.exec(argv, execOpts);

  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  if (options?.onRunningProcessProbe) {
    const probe = options.onRunningProcessProbe;
    probeTimer = setTimeout(() => {
      void probe.inspect(proc.pid).catch(() => {
        // Best-effort observation must not change process outcome.
      });
    }, probe.afterMs);
  }
  try {
    const out = await proc.output({
      maxBytes: options?.maxOutputBytes ?? MAX_OUTPUT_BYTES,
      timeout: Math.min(
        options?.deadline?.remainingMs() ?? Number.POSITIVE_INFINITY,
        processTimeout + 5_000,
      ),
    });

    return {
      exit_code: out.exitCode,
      stdout: decodeOutput(out.stdout),
      stderr: decodeOutput(out.stderr),
      timed_out: Boolean(out.timedOut || options?.deadline?.isExpired()),
      truncated: Boolean(out.truncated),
    };
  } catch (err: unknown) {
    if (err instanceof ProcessWaitTimeoutError) {
      try {
        await proc.kill();
      } catch {
        // ignore
      }
      return {
        exit_code: -1,
        stdout: "",
        stderr: "",
        timed_out: true,
        truncated: false,
      };
    }
    throw err;
  } finally {
    if (probeTimer) clearTimeout(probeTimer);
  }
}

/** Drop an incomplete trailing UTF-8 sequence retained at a byte cutoff. */
function decodeOutput(bytes: Uint8Array | string): string {
  // Some narrow test doubles still provide decoded output; the pinned SDK returns bytes.
  if (typeof bytes === "string") return bytes;
  let end = bytes.byteLength;
  let start = end - 1;
  while (start >= 0 && ((bytes[start] ?? 0) & 0xc0) === 0x80) start--;
  if (start >= 0) {
    const lead = bytes[start] ?? 0;
    const expected = lead < 0x80 ? 1 : lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
    if (end - start < expected) end = start;
  }
  return new TextDecoder().decode(bytes.subarray(0, end));
}

/**
 * Discovers the dev server process matching the exact signature:
 * - state == "running"
 * - cwd == "/workspace/project"
 * - command == exact DEV_SERVER_ARGV
 */
export async function findDevServerProcess(
  sandbox: ISandbox,
): Promise<ProcessStatus | null> {
  const procs = await sandbox.listProcesses();
  const found = procs.find((p) => {
    if (p.state !== "running") return false;
    if (p.cwd !== PROJECT_DIR) return false;
    if (!p.command || p.command.length !== DEV_SERVER_ARGV.length) return false;
    return p.command.every((arg, idx) => arg === DEV_SERVER_ARGV[idx]);
  });
  return found || null;
}

/**
 * Starts the generated application's standard dev server and strictly gates on port readiness.
 */
export async function startDevServer(
  sandbox: ISandbox,
  options?: { timeoutMs?: number | undefined },
): Promise<{ processId: string; port: number }> {
  const proc = await sandbox.exec([...DEV_SERVER_ARGV], {
    cwd: PROJECT_DIR,
    env: {
      NODE_ENV: "development",
      PORT: String(DEV_SERVER_PORT),
      VIBEEASY_D1_PERSIST_PATH: LOCAL_D1_PERSIST_PATH,
    },
  });

  const readyTimeout = options?.timeoutMs ?? DEV_SERVER_READY_TIMEOUT_MS;
  const started = Date.now();

  try {
    await proc.waitForPort(DEV_SERVER_PORT, {
      timeout: readyTimeout,
      mode: "http",
      status: { min: 200, max: 499 },
    });
  } catch (err: unknown) {
    const failure =
      err instanceof ProcessExitedBeforeReadyError
        ? "early_exit"
        : err instanceof ProcessReadyTimeoutError
          ? "readiness_timeout"
          : err instanceof ProcessAbortedError
            ? "wait_aborted"
            : "provider_wait_failure";
    const evidence: DevServerStartupEvidence = {
      failure,
      processState: "unknown",
      stdout: "",
      stderr: "",
      outputTruncated: false,
      outputCategory: "no_output",
      outputBytes: 0,
      statusInspection: "failed",
      outputInspection: "failed",
      cleanup: "ok",
      durationMs: Math.max(0, Date.now() - started),
    };
    try {
      const status = await proc.status();
      evidence.processState = status.state;
      evidence.statusInspection = "ok";
      if (status.state === "exited") evidence.exitCode = status.exit.code;
    } catch {
      // Status is observational; its failure cannot replace readiness failure.
    }
    const stdout: Uint8Array[] = [];
    const stderr: Uint8Array[] = [];
    let retained = 0;
    try {
      const stream = await proc.logs({
        replay: true,
        follow: false,
        signal: AbortSignal.timeout(STARTUP_EVIDENCE_TIMEOUT_MS),
      });
      const reader = stream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value.type === "truncated") evidence.outputTruncated = true;
          if (value.type !== "stdout" && value.type !== "stderr") continue;
          const kept = value.data.subarray(
            0,
            Math.max(0, STARTUP_EVIDENCE_BYTES - retained),
          );
          if (kept.length)
            (value.type === "stdout" ? stdout : stderr).push(kept);
          retained += kept.length;
          if (
            kept.length < value.data.length ||
            retained === STARTUP_EVIDENCE_BYTES
          ) {
            evidence.outputTruncated = true;
            break;
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
      evidence.outputInspection = "ok";
    } catch {
      // Log retrieval is best effort and bounded independently of readiness.
    }
    const join = (chunks: Uint8Array[]) => {
      const bytes = new Uint8Array(
        chunks.reduce((n, chunk) => n + chunk.length, 0),
      );
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      return decodeOutput(bytes);
    };
    evidence.stdout = join(stdout);
    evidence.stderr = join(stderr);
    evidence.outputBytes = retained;
    const sample = `${evidence.stdout}\n${evidence.stderr}`;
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
            : retained > 0
              ? "other_output"
              : "no_output";
    try {
      await proc.kill();
    } catch {
      evidence.cleanup = "failed";
    }
    const known =
      failure === "early_exit" ||
      (failure === "readiness_timeout" && evidence.processState !== "unknown");
    const error = new VibeEasyError(
      known ? "workspace.unavailable" : "workspace.outcome_unknown",
      {
        cause: err,
        diagnostic: {
          provider_failure_kind: failure,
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

  return { processId: proc.id, port: DEV_SERVER_PORT };
}

/**
 * Fetches dev server logs by observing the exact process.
 * Observation only: never wakes compute or mutates state if process is not running.
 */
export async function getDevServerLogs(
  sandbox: ISandbox,
  maxOutputBytes: number = MAX_OUTPUT_BYTES,
): Promise<SandboxLogs> {
  const devProc = await findDevServerProcess(sandbox);
  if (!devProc) {
    return {
      process_id: null,
      stdout: "",
      stderr: "",
      truncated: false,
      status: "not_running",
    };
  }

  try {
    const proc = await sandbox.getProcess(devProc.id);
    if (!proc) {
      return {
        process_id: devProc.id,
        stdout: "",
        stderr: "",
        truncated: false,
        status: "not_running",
      };
    }

    const stream = await proc.logs({ replay: true, follow: false });
    const reader = stream.getReader();
    const stdoutChunks: Uint8Array[] = [];
    const stderrChunks: Uint8Array[] = [];
    let retainedBytes = 0;
    let truncated = false;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        if (
          (value.type === "stdout" || value.type === "stderr") &&
          value.data
        ) {
          const remaining = Math.max(0, maxOutputBytes - retainedBytes);
          const kept = value.data.slice(0, remaining);
          if (kept.byteLength > 0) {
            (value.type === "stdout" ? stdoutChunks : stderrChunks).push(kept);
            retainedBytes += kept.byteLength;
          }
          if (kept.byteLength < value.data.byteLength) truncated = true;
        } else if (value.type === "truncated") {
          truncated = true;
        }
        if (retainedBytes >= maxOutputBytes) {
          truncated = true;
          break;
        }
      }
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }

    const decodeChunks = (chunks: Uint8Array[]) => {
      const bytes = new Uint8Array(
        chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0),
      );
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return decodeOutput(bytes);
    };

    return {
      process_id: devProc.id,
      stdout: decodeChunks(stdoutChunks),
      stderr: decodeChunks(stderrChunks),
      truncated,
      status: "running",
    };
  } catch {
    return {
      process_id: devProc.id,
      stdout: "",
      stderr: "",
      truncated: false,
      status: "read_error",
    };
  }
}

/**
 * Stops the dev server process if currently running.
 */
export async function stopDevServer(sandbox: ISandbox): Promise<void> {
  const devProc = await findDevServerProcess(sandbox);
  if (devProc) {
    try {
      const proc = await sandbox.getProcess(devProc.id);
      if (proc) {
        await proc.kill();
      }
    } catch {
      // process may have already exited
    }
  }
}

/** A checkpoint must fail closed if the canonical DB-writing server survives kill. */
export async function quiesceDevServer(
  sandbox: ISandbox,
  timeoutMs = DEV_SERVER_READY_TIMEOUT_MS,
): Promise<boolean> {
  const running = await findDevServerProcess(sandbox);
  if (!running) return false;
  // The SDK handle tracks the pnpm parent, while Vite and workerd share its
  // Linux process group. Signalling only the parent can leave the old workerd
  // serving a stale D1 view after migrations have changed the backing file.
  // The command checks that pnpm leads its own group before signalling it.
  const stopGroup = `
(async () => {
const fs = require("node:fs");
const pid = Number(process.argv[1]);
const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
if (Number(fields[2]) !== pid) process.exit(2);
const alive = () => {
  try { process.kill(-pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
process.kill(-pid, 'SIGTERM');
const pause = () => new Promise(resolve => setTimeout(resolve, 50));
const termDeadline = Date.now() + 5000;
while (alive() && Date.now() < termDeadline) await pause();
if (alive()) process.kill(-pid, 'SIGKILL');
const killDeadline = Date.now() + 5000;
while (alive() && Date.now() < killDeadline) await pause();
if (alive()) process.exit(3);
})().catch(() => process.exit(4));
`;
  const stopped = await runCommand(
    sandbox,
    ["node", "-e", stopGroup, String(running.pid)],
    {
      cwd: PROJECT_DIR,
      timeoutMs: Math.min(timeoutMs, 12_000),
      maxOutputBytes: 1_024,
    },
  );
  if (stopped.timed_out || stopped.exit_code !== 0) {
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("checkpoint_dev_process_group_still_running"),
    });
  }
  if (await findDevServerProcess(sandbox)) {
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("checkpoint_dev_server_still_running"),
    });
  }
  return true;
}
