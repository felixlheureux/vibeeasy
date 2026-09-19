import type { ISandbox } from "@cloudflare/sandbox";
import { GitManager, APP_DIR, type CheckpointResult } from "./git.js";
import { ProcessManager, type ExecResult } from "./processes.js";

export interface EnsureWorkspaceOptions {
  repository: string;
  branch?: string | undefined;
  devCommand?: string | undefined;
  devPort?: number | undefined;
}

export interface WorkspaceStatusResult {
  status: "ready" | "cold" | "stopped";
  branch: string;
  head_sha?: string | null | undefined;
  dev_process_id?: string | null | undefined;
  dev_process_port?: number | null | undefined;
}

export class WorkspaceManager {
  private git = new GitManager();
  private processes = new ProcessManager();
  private activeDevProcessId: string | null = null;
  private activeDevPort: number = 5173;

  async ensure(sandbox: ISandbox, opts: EnsureWorkspaceOptions): Promise<WorkspaceStatusResult> {
    const branch = opts.branch ?? "vibeeasy/dev";
    const port = opts.devPort ?? 5173;

    // 1. Inspect reality: ensure git repository exists on branch
    await this.git.ensureRepo(sandbox, opts.repository, branch);

    // 2. Install dependencies if package.json exists and node_modules does not
    const pkgCheck = await sandbox.exec(["test", "-f", `${APP_DIR}/package.json`]);
    const pkgOut = await pkgCheck.output({ encoding: "utf8" });
    if (pkgOut.exitCode === 0) {
      const nmCheck = await sandbox.exec(["test", "-d", `${APP_DIR}/node_modules`]);
      const nmOut = await nmCheck.output({ encoding: "utf8" });
      if (nmOut.exitCode !== 0) {
        const installProc = await sandbox.exec(["pnpm", "install"], { cwd: APP_DIR });
        await installProc.output({ encoding: "utf8" });
      }
    }

    // 3. Check if dev server is running
    let isRunning = false;
    if (this.activeDevProcessId) {
      isRunning = await this.processes.isProcessRunning(sandbox, this.activeDevProcessId);
    }

    if (!isRunning) {
      const launch = await this.processes.startDevServer(sandbox, opts.devCommand, port);
      this.activeDevProcessId = launch.processId;
      this.activeDevPort = launch.port;
    }

    const headSha = await this.git.getHeadSha(sandbox);

    return {
      status: "ready",
      branch,
      head_sha: headSha,
      dev_process_id: this.activeDevProcessId,
      dev_process_port: this.activeDevPort,
    };
  }

  async inspect(sandbox: ISandbox, branch = "vibeeasy/dev"): Promise<WorkspaceStatusResult> {
    let isRunning = false;
    if (this.activeDevProcessId) {
      isRunning = await this.processes.isProcessRunning(sandbox, this.activeDevProcessId);
    }

    const headSha = await this.git.getHeadSha(sandbox);

    return {
      status: isRunning ? "ready" : "cold",
      branch,
      head_sha: headSha,
      dev_process_id: isRunning ? this.activeDevProcessId : null,
      dev_process_port: isRunning ? this.activeDevPort : null,
    };
  }

  async exec(
    sandbox: ISandbox,
    command: string,
    args?: string[] | undefined,
    cwd?: string | undefined,
    env?: Record<string, string> | undefined,
    timeoutMs?: number | undefined
  ): Promise<ExecResult> {
    return this.processes.execCommand(sandbox, command, args, cwd, env, timeoutMs);
  }

  async checkpoint(
    sandbox: ISandbox,
    message: string | undefined,
    branch: string
  ): Promise<CheckpointResult> {
    return this.git.checkpoint(sandbox, message, branch);
  }

  async recreate(sandbox: ISandbox): Promise<void> {
    if (this.activeDevProcessId) {
      await this.processes.stopProcess(sandbox, this.activeDevProcessId);
      this.activeDevProcessId = null;
    }
    // Remove working tree
    await sandbox.exec(["rm", "-rf", APP_DIR]);
  }

  async stop(sandbox: ISandbox): Promise<void> {
    if (this.activeDevProcessId) {
      await this.processes.stopProcess(sandbox, this.activeDevProcessId);
      this.activeDevProcessId = null;
    }
  }
}
