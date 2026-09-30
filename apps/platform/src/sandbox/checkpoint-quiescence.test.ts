import { ErrorCode, ProcessWaitTimeoutError } from "@cloudflare/sandbox/errors";
import { describe, expect, it, vi } from "vitest";
import { DEV_SERVER_ARGV, PROJECT_DIR, quiesceDevServer } from "./processes.js";

const running = {
  id: "dev-1",
  pid: 100,
  state: "running",
  cwd: PROJECT_DIR,
  command: [...DEV_SERVER_ARGV],
};

describe("checkpoint DB quiescence", () => {
  it("waits for the canonical dev server to exit before continuing", async () => {
    const events: string[] = [];
    const sandbox = {
      listProcesses: vi.fn(async () => {
        events.push("inspect");
        return events.includes("wait") ? [] : [running];
      }),
      getProcess: vi.fn(async () => ({
        kill: async () => {
          events.push("kill");
        },
        waitForExit: async () => {
          events.push("wait");
        },
      })),
    };
    await expect(quiesceDevServer(sandbox as never)).resolves.toBe(true);
    expect(events).toEqual(["inspect", "kill", "wait", "inspect"]);
  });

  it("uses SIGKILL before pnpm can leave a descendant writing to D1", async () => {
    const signals: number[] = [];
    const sandbox = {
      listProcesses: vi.fn(async () => (signals.includes(9) ? [] : [running])),
      getProcess: vi.fn(async () => ({
        kill: async (signal = 15) => {
          signals.push(signal);
        },
        waitForExit: async () => {},
      })),
    };
    await expect(quiesceDevServer(sandbox as never)).resolves.toBe(true);
    expect(signals).toEqual([9]);
  });

  it("accepts a local wait timeout only when inspection proves the writer is gone", async () => {
    let inspected = 0;
    const sandbox = {
      listProcesses: vi.fn(async () => (++inspected === 1 ? [running] : [])),
      getProcess: vi.fn(async () => ({
        kill: async () => {},
        waitForExit: async () => {
          throw new ProcessWaitTimeoutError({
            code: ErrorCode.PROCESS_WAIT_TIMEOUT,
            message: "Process waitForExit did not complete within 5000ms",
            context: {
              processId: running.id,
              operation: "waitForExit",
              timeout: 5_000,
            },
            httpStatus: 408,
            timestamp: new Date().toISOString(),
          });
        },
      })),
    };
    await expect(quiesceDevServer(sandbox as never)).resolves.toBe(true);
  });

  it("fails closed if the DB-writing process remains active", async () => {
    const sandbox = {
      listProcesses: vi.fn(async () => [running]),
      getProcess: vi.fn(async () => ({
        kill: async () => {},
        waitForExit: async () => {},
      })),
    };
    await expect(quiesceDevServer(sandbox as never)).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
  });
});
