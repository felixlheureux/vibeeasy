import {
  ProcessExitedBeforeReadyError,
  ProcessReadyTimeoutError,
  ProcessWaitTimeoutError,
} from "@cloudflare/sandbox/errors";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDiagnosticContext, publicError } from "../errors.js";
import { OperationDeadline } from "./deadlines.js";
import {
  getDevServerLogs,
  getDevServerStartupEvidence,
  runCommand,
  startDevServer,
} from "./processes.js";

const encoder = new TextEncoder();
const output = (stdout: string, stderr = "", extra = {}) => ({
  exitCode: 0,
  stdout: encoder.encode(stdout),
  stderr: encoder.encode(stderr),
  timedOut: false,
  truncated: false,
  ...extra,
});

afterEach(() => vi.useRealTimers());

describe("bounded process execution", () => {
  it("passes a remote timeout and bounded local wait from the same deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(10_000);
    const handle = { output: vi.fn(async () => output("done")) };
    const sandbox = {
      exec: vi.fn(async () => {
        vi.setSystemTime(13_000);
        return handle;
      }),
    };
    const result = await runCommand(sandbox as never, ["test"], {
      timeoutMs: 5_000,
      deadline: new OperationDeadline(8_000, 10_000),
      maxOutputBytes: 7,
    });
    expect(sandbox.exec).toHaveBeenCalledWith(
      ["test"],
      expect.objectContaining({ timeout: 5_000 }),
    );
    expect(handle.output).toHaveBeenCalledWith({ maxBytes: 7, timeout: 5_000 });
    expect(result).toMatchObject({ stdout: "done", timed_out: false });
  });

  it("caps the local wait near the remote process ceiling when the operation has more time", async () => {
    const handle = { output: vi.fn(async () => output("done")) };
    const sandbox = { exec: vi.fn(async () => handle) };
    await runCommand(sandbox as never, ["git", "clone"], {
      timeoutMs: 25_000,
      deadline: new OperationDeadline(120_000),
    });
    expect(handle.output).toHaveBeenCalledWith(
      expect.objectContaining({ timeout: 30_000 }),
    );
  });

  it("keeps remote timeouts and late completions unknown", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(10_000);
    const remote = {
      exec: vi.fn(async () => ({
        output: async () => output("side effect", "", { timedOut: true }),
      })),
    };
    expect(
      (await runCommand(remote as never, ["mutate"], { timeoutMs: 500 }))
        .timed_out,
    ).toBe(true);
    const late = {
      exec: vi.fn(async () => ({
        output: async () => {
          vi.setSystemTime(12_001);
          return output("side effect");
        },
      })),
    };
    const result = await runCommand(late as never, ["mutate"], {
      timeoutMs: 500,
      deadline: new OperationDeadline(2_000, 10_000),
    });
    expect(result.timed_out).toBe(true);
  });

  it("kills after a local wait timeout without declaring a completed outcome", async () => {
    const waitError = Object.create(ProcessWaitTimeoutError.prototype);
    const kill = vi.fn(async () => {});
    const sandbox = {
      exec: vi.fn(async () => ({
        output: async () => {
          throw waitError;
        },
        kill,
      })),
    };
    const result = await runCommand(sandbox as never, ["mutate"], {
      timeoutMs: 50,
    });
    expect(result).toMatchObject({ timed_out: true, exit_code: -1 });
    expect(kill).toHaveBeenCalledOnce();
  });

  it("returns combined byte-bounded UTF-8 output with explicit truncation", async () => {
    // The pinned SDK applies maxBytes while collecting both streams together.
    const handle = {
      output: vi.fn(async () =>
        output("😀x", "large", {
          stdout: encoder.encode("😀"),
          stderr: encoder.encode("l"),
          truncated: true,
        }),
      ),
    };
    const result = await runCommand(
      { exec: async () => handle } as never,
      ["noisy"],
      {
        maxOutputBytes: 5,
      },
    );
    expect(handle.output).toHaveBeenCalledWith(
      expect.objectContaining({ maxBytes: 5 }),
    );
    expect(result).toMatchObject({
      stdout: "😀",
      stderr: "l",
      truncated: true,
    });
    expect(encoder.encode(result.stdout + result.stderr).byteLength).toBe(5);
  });

  it("drops an incomplete UTF-8 suffix at a byte cutoff", async () => {
    const bytes = encoder.encode("a😀").subarray(0, 3);
    const result = await runCommand(
      {
        exec: async () => ({
          output: async () => ({
            ...output(""),
            stdout: bytes,
            truncated: true,
          }),
        }),
      } as never,
      ["noisy"],
      { maxOutputBytes: 3 },
    );
    expect(result).toMatchObject({ stdout: "a", truncated: true });
    expect(result.stdout).not.toContain("�");
  });
});

describe("bounded dev-server logs", () => {
  it("returns without opening a process when no dev server is running", async () => {
    const getProcess = vi.fn();
    const result = await getDevServerLogs(
      { listProcesses: async () => [], getProcess } as never,
      5,
    );
    expect(result).toMatchObject({
      status: "not_running",
      stdout: "",
      stderr: "",
    });
    expect(getProcess).not.toHaveBeenCalled();
  });

  it("stops reading and cancels the subscription at the combined byte limit", async () => {
    const cancel = vi.fn(async () => {});
    const read = vi.fn().mockResolvedValueOnce({
      done: false,
      value: { type: "stdout", data: encoder.encode("😀long") },
    });
    const reader = { read, cancel, releaseLock: vi.fn() };
    const logs = vi.fn(async () => ({ getReader: () => reader }));
    const sandbox = {
      listProcesses: async () => [
        {
          id: "internal",
          state: "running",
          cwd: "/workspace/project",
          command: ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"],
        },
      ],
      getProcess: async () => ({
        logs,
      }),
    };
    const result = await getDevServerLogs(sandbox as never, 5);
    expect(result).toMatchObject({
      stdout: "😀l",
      truncated: true,
      status: "running",
    });
    expect(read).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
    expect(logs).toHaveBeenCalledWith({ replay: true, follow: false });
  });

  it("does not copy a provider failure message into a public log result", async () => {
    const sandbox = {
      listProcesses: async () => [
        {
          id: "internal",
          state: "running",
          cwd: "/workspace/project",
          command: ["pnpm", "dev", "--host", "0.0.0.0", "--port", "5173"],
        },
      ],
      getProcess: async () => {
        throw new Error("secret customer stdout");
      },
    };
    expect(await getDevServerLogs(sandbox as never, 5)).toMatchObject({
      status: "read_error",
      stdout: "",
      stderr: "",
    });
  });
});

describe("dev-server readiness failure", () => {
  const failure = (prototype: object) => Object.create(prototype) as Error;
  const start = async (
    waitError: Error,
    overrides: Record<string, unknown> = {},
  ) => {
    const events: string[] = [];
    const handle = {
      id: "internal-process",
      waitForPort: vi.fn(async () => {
        throw waitError;
      }),
      status: vi.fn(async () => ({ state: "running" })),
      logs: vi.fn(async () => ({
        getReader: () => ({
          read: vi
            .fn()
            .mockResolvedValueOnce({
              done: false,
              value: {
                type: "stderr",
                data: encoder.encode("startup failure secret"),
              },
            })
            .mockResolvedValueOnce({ done: true }),
          cancel: async () => {
            events.push("capture");
          },
          releaseLock: () => {},
        }),
      })),
      kill: vi.fn(async () => {
        events.push("kill");
      }),
      ...overrides,
    };
    const sandbox = { exec: async () => handle };
    let caught: Error | undefined;
    try {
      await startDevServer(sandbox as never);
    } catch (error) {
      caught = error as Error;
    }
    expect(caught).toBeDefined();
    return { caught: caught as Error, handle, events };
  };

  it("keeps early exit as the exact cause and captures bounded output before kill", async () => {
    const original = failure(ProcessExitedBeforeReadyError.prototype);
    const { caught, events } = await start(original, {
      status: async () => ({ state: "exited", exit: { code: 2 } }),
    });
    expect((caught as Error & { code: string }).code).toBe(
      "workspace.unavailable",
    );
    expect(caught.cause).toBe(original);
    expect(getDevServerStartupEvidence(caught)).toMatchObject({
      failure: "early_exit",
      processState: "exited",
      exitCode: 2,
      stderr: "startup failure secret",
    });
    expect(events).toEqual(["capture", "kill"]);
    expect(JSON.stringify(publicError(caught))).not.toContain(
      "startup failure secret",
    );
  });

  it("distinguishes a running timeout and bounds retained bytes", async () => {
    const original = failure(ProcessReadyTimeoutError.prototype);
    const { caught } = await start(original, {
      logs: async () => ({
        getReader: () => ({
          read: async () => ({
            done: false,
            value: { type: "stdout", data: encoder.encode("x".repeat(5000)) },
          }),
          cancel: async () => {},
          releaseLock: () => {},
        }),
      }),
    });
    expect((caught as Error & { code: string }).code).toBe(
      "workspace.unavailable",
    );
    expect(caught.cause).toBe(original);
    const evidence = getDevServerStartupEvidence(caught);
    expect(encoder.encode(evidence?.stdout ?? "").length).toBe(4096);
    expect(evidence).toMatchObject({
      failure: "readiness_timeout",
      processState: "running",
      outputTruncated: true,
    });
    expect(getDiagnosticContext(caught)).toMatchObject({
      provider_failure_kind: "readiness_timeout",
      process_state: "running",
    });
  });

  it("preserves the wait failure when inspection and cleanup also fail", async () => {
    const original = failure(ProcessReadyTimeoutError.prototype);
    const { caught } = await start(original, {
      status: async () => {
        throw new Error("status failed");
      },
      logs: async () => {
        throw new Error("logs failed");
      },
      kill: async () => {
        throw new Error("kill failed");
      },
    });
    expect((caught as Error & { code: string }).code).toBe(
      "workspace.outcome_unknown",
    );
    expect(caught.cause).toBe(original);
    expect(getDevServerStartupEvidence(caught)).toMatchObject({
      processState: "unknown",
      statusInspection: "failed",
      outputInspection: "failed",
      cleanup: "failed",
    });
    expect(JSON.stringify(publicError(caught))).not.toContain("logs failed");
  });

  it("retains partial bounded output if the diagnostic stream fails", async () => {
    const original = failure(ProcessReadyTimeoutError.prototype);
    const read = vi
      .fn()
      .mockResolvedValueOnce({
        done: false,
        value: { type: "stderr", data: encoder.encode("EADDRINUSE") },
      })
      .mockRejectedValueOnce(new Error("stream interrupted"));
    const { caught } = await start(original, {
      logs: async () => ({
        getReader: () => ({
          read,
          cancel: async () => {},
          releaseLock: () => {},
        }),
      }),
    });
    expect(caught.cause).toBe(original);
    expect(getDevServerStartupEvidence(caught)).toMatchObject({
      stderr: "EADDRINUSE",
      outputCategory: "port_in_use",
      outputInspection: "failed",
    });
  });

  it("leaves successful startup untouched", async () => {
    const kill = vi.fn();
    const result = await startDevServer({
      exec: async () => ({ id: "ready", waitForPort: async () => {}, kill }),
    } as never);
    expect(result).toEqual({ processId: "ready", port: 5173 });
    expect(kill).not.toHaveBeenCalled();
  });
});
