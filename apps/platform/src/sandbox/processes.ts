import type { ISandbox, ProcessStatus } from "@cloudflare/sandbox";
import { ProcessWaitTimeoutError } from "@cloudflare/sandbox/errors";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {} from "@vibeeasy/contracts";
import type { IOperationDeadline } from "./deadlines.js";

export const PROJECT_DIR = "/workspace/project";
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

  try {
    const out = await proc.output({
      maxBytes: options?.maxOutputBytes ?? MAX_OUTPUT_BYTES,
      timeout: options?.deadline?.remainingMs() ?? processTimeout + 5_000,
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
    env: { NODE_ENV: "development", PORT: String(DEV_SERVER_PORT) },
  });

  const readyTimeout = options?.timeoutMs ?? DEV_SERVER_READY_TIMEOUT_MS;

  try {
    await proc.waitForPort(DEV_SERVER_PORT, {
      timeout: readyTimeout,
      mode: "http",
      status: { min: 200, max: 499 },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      await proc.kill();
    } catch {
      // ignore
    }
    throw new Error(
      `Dev server failed to become ready on port ${DEV_SERVER_PORT}: ${msg}`,
    );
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

    const stream = await proc.logs({ replay: true });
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
