import { describe, expect, it, vi } from "vitest";
import { DEV_SERVER_ARGV, PROJECT_DIR, quiesceDevServer } from "./processes.js";

const running = {
  id: "dev-1",
  pid: 100,
  state: "running",
  cwd: PROJECT_DIR,
  command: [...DEV_SERVER_ARGV],
};

function sandboxForStop(exitCode = 0, stillRunning = false) {
  const exec = vi.fn(async () => ({
    output: async () => ({
      exitCode,
      stdout: new Uint8Array(),
      stderr: new Uint8Array(),
      timedOut: false,
      truncated: false,
    }),
  }));
  const listProcesses = vi
    .fn()
    .mockResolvedValueOnce([running])
    .mockResolvedValue(stillRunning ? [running] : []);
  return { exec, listProcesses };
}

describe("checkpoint DB quiescence", () => {
  it("signals the dev process group and verifies it is gone", async () => {
    const sandbox = sandboxForStop();
    await expect(quiesceDevServer(sandbox as never)).resolves.toBe(true);
    expect(sandbox.exec).toHaveBeenCalledOnce();
    const [argv] = sandbox.exec.mock.calls[0] as unknown as [string[]];
    expect(argv).toMatchObject(["node", "-e", expect.any(String), "100"]);
    expect(argv[2]).toContain("Number(fields[2]) !== pid");
    expect(argv[2]).toContain("process.kill(-pid, 'SIGTERM')");
    expect(argv[2]).toContain("process.kill(-pid, 'SIGKILL')");
    expect(sandbox.listProcesses).toHaveBeenCalledTimes(2);
  });

  it("fails closed when group termination fails", async () => {
    const sandbox = sandboxForStop(3);
    await expect(quiesceDevServer(sandbox as never)).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
  });

  it("fails closed if the tracked process remains active", async () => {
    const sandbox = sandboxForStop(0, true);
    await expect(quiesceDevServer(sandbox as never)).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
  });
});
