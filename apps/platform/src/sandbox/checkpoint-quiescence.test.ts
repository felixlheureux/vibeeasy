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
