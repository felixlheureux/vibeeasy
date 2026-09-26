import { ProcessWaitTimeoutError } from "@cloudflare/sandbox/errors";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OperationDeadline } from "./deadlines.js";
import { getDevServerLogs, runCommand } from "./processes.js";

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
        logs: async () => ({ getReader: () => reader }),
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
