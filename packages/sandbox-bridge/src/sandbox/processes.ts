import type { ISandbox, SandboxProcess } from "@cloudflare/sandbox";
import { APP_DIR } from "./git.js";

export interface ExecResult {
  exit_code: number;
  stdout: string;
  stderr: string;
}

export class ProcessManager {
  async startDevServer(
    sandbox: ISandbox,
    devCommand?: string | undefined,
    devPort: number = 5173
  ): Promise<{ processId: string; port: number }> {
    const defaultParts: [string, ...string[]] = ["pnpm", "dev", "--host", "0.0.0.0", "--port", String(devPort)];
    const commandParts: [string, ...string[]] = devCommand
      ? (devCommand.split(" ") as [string, ...string[]])
      : defaultParts;

    const proc = await sandbox.exec(commandParts, {
      cwd: APP_DIR,
      env: { NODE_ENV: "development", PORT: String(devPort) },
    });

    await this.waitForReady(proc, devPort, 15000);
    return { processId: proc.id, port: devPort };
  }

  async isProcessRunning(sandbox: ISandbox, processId: string): Promise<boolean> {
    try {
      const proc = await sandbox.getProcess(processId);
      return proc !== null;
    } catch {
      return false;
    }
  }

  async stopProcess(sandbox: ISandbox, processId: string): Promise<void> {
    try {
      const proc = await sandbox.getProcess(processId);
      if (proc) {
        await proc.kill();
      }
    } catch {
      // process may have exited
    }
  }

  async execCommand(
    sandbox: ISandbox,
    command: string,
    args?: string[] | undefined,
    cwd?: string | undefined,
    env?: Record<string, string> | undefined,
    timeoutMs?: number | undefined
  ): Promise<ExecResult> {
    const fullCommand: [string, ...string[]] = args && args.length > 0
      ? [command, ...args]
      : (command.split(" ") as [string, ...string[]]);

    const execOpts: { cwd: string; env?: Record<string, string>; timeout?: number } = {
      cwd: cwd || APP_DIR,
    };
    if (env !== undefined) {
      execOpts.env = env;
    }
    if (timeoutMs !== undefined) {
      execOpts.timeout = timeoutMs;
    }

    const proc = await sandbox.exec(fullCommand, execOpts);

    const output = await proc.output({ encoding: "utf8" });
    return {
      exit_code: output.exitCode,
      stdout: output.stdout || "",
      stderr: output.stderr || "",
    };
  }

  async waitForReady(process: SandboxProcess, port: number, timeoutMs = 15000): Promise<void> {
    try {
      await process.waitForPort(port, { timeout: timeoutMs });
    } catch {
      // Port wait timed out or process exited
    }
  }
}
