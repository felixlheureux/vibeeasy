import { describe, it, expect } from "vitest";
import {
  findDevServerProcess,
  startDevServer,
  runCommand,
  getDevServerLogs,
  DEV_SERVER_ARGV,
  DEV_SERVER_PORT,
  APP_DIR,
} from "../../src/sandbox/processes.js";

describe("Process discovery and management", () => {
  it("finds dev server only on exact argv, cwd, and running state", async () => {
    const matchingProc = {
      id: "proc_dev_valid",
      pid: 1001,
      state: "running" as const,
      cwd: APP_DIR,
      command: [...DEV_SERVER_ARGV],
      startedAt: new Date().toISOString(),
    };

    const wrongCwd = {
      ...matchingProc,
      id: "proc_wrong_cwd",
      cwd: "/other/dir",
    };

    const wrongArgv = {
      ...matchingProc,
      id: "proc_wrong_argv",
      command: ["pnpm", "build"],
    };

    const stoppedState = {
      ...matchingProc,
      id: "proc_stopped",
      state: "stopped" as const,
    };

    const mockSandbox = {
      listProcesses: async () => [wrongCwd, wrongArgv, stoppedState, matchingProc],
    };

    const found = await findDevServerProcess(mockSandbox as any);
    expect(found).not.toBeNull();
    expect(found?.id).toBe("proc_dev_valid");
  });

  it("returns null when no matching dev process exists", async () => {
    const mockSandbox = {
      listProcesses: async () => [
        {
          id: "proc_unrelated",
          state: "running" as const,
          cwd: APP_DIR,
          command: ["node", "server.js"],
        },
      ],
    };

    const found = await findDevServerProcess(mockSandbox as any);
    expect(found).toBeNull();
  });

  it("fails startDevServer and kills process if waitForPort rejects", async () => {
    let killed = false;
    const mockSandbox = {
      exec: async () => ({
        id: "proc_hanging_dev",
        waitForPort: async () => {
          throw new Error("Port 5173 did not open within 15000ms");
        },
        kill: async () => {
          killed = true;
        },
      }),
    };

    await expect(startDevServer(mockSandbox as any)).rejects.toThrow(
      /Dev server failed to become ready on port 5173/
    );
    expect(killed).toBe(true);
  });

  it("successfully starts dev server and gates on port readiness", async () => {
    const mockSandbox = {
      exec: async (argv: string[]) => {
        expect(argv).toEqual([...DEV_SERVER_ARGV]);
        return {
          id: "proc_ready_dev",
          waitForPort: async (port: number) => {
            expect(port).toBe(DEV_SERVER_PORT);
          },
          kill: async () => {},
        };
      },
    };

    const res = await startDevServer(mockSandbox as any);
    expect(res.processId).toBe("proc_ready_dev");
    expect(res.port).toBe(DEV_SERVER_PORT);
  });

  it("reports timedOut and truncated from proc.output correctly in runCommand", async () => {
    const mockSandbox = {
      exec: async (cmd: string[]) => ({
        output: async () => ({
          exitCode: 124,
          stdout: "partial output",
          stderr: "timed out",
          timedOut: true,
          truncated: true,
        }),
      }),
    };

    const res = await runCommand(mockSandbox as any, ["sleep", "100"]);
    expect(res.exit_code).toBe(124);
    expect(res.timed_out).toBe(true);
    expect(res.truncated).toBe(true);
    expect(res.stdout).toBe("partial output");
  });

  it("returns not_running when observing logs without a running dev process", async () => {
    const mockSandbox = {
      listProcesses: async () => [],
    };

    const logs = await getDevServerLogs(mockSandbox as any);
    expect(logs.status).toBe("not_running");
    expect(logs.process_id).toBeNull();
    expect(logs.stdout).toBe("");
  });
});
