import type { ISandbox } from "@cloudflare/sandbox";
import { GitManager, type WorkspaceSpec, type CheckpointResult } from "./git.js";
import {
  APP_DIR,
  DEV_SERVER_PORT,
  findDevServerProcess,
  startDevServer,
  stopDevServer,
  runCommand,
} from "./processes.js";

export interface WorkspaceStatusResult {
  status: "ready" | "cold" | "stopped";
  branch: string;
  head_sha: string | null;
  dev_process_id: string | null;
  dev_process_port: number | null;
}

export class WorkspaceManager {
  private git = new GitManager();

  /**
   * Dedicated hydration primitive: guarantees working tree is cloned and on the expected branch.
   * Does NOT start dev server or install dependencies.
   */
  async hydrate(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    gitToken?: string | undefined
  ): Promise<void> {
    await this.git.hydrateWorkspace(sandbox, spec, gitToken);
  }

  /**
   * Ensures the entire development sandbox:
   * 1. Hydrates Git repository
   * 2. Runs pnpm install --frozen-lockfile if node_modules missing
   * 3. Discovers or launches pnpm dev
   * 4. Verifies port 5173 is open and responding
   */
  async ensure(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    gitToken?: string | undefined
  ): Promise<WorkspaceStatusResult> {
    // 1. Hydrate Git checkout
    await this.git.hydrateWorkspace(sandbox, spec, gitToken);

    // 2. Install dependencies if package.json exists and node_modules does not
    const pkgCheck = await runCommand(sandbox, ["test", "-f", `${APP_DIR}/package.json`]);
    if (pkgCheck.exit_code === 0) {
      const nmCheck = await runCommand(sandbox, ["test", "-d", `${APP_DIR}/node_modules`]);
      if (nmCheck.exit_code !== 0) {
        const installRes = await runCommand(sandbox, ["pnpm", "install", "--frozen-lockfile"], { cwd: APP_DIR });
        if (installRes.exit_code !== 0) {
          throw new Error(`pnpm install failed with exit code ${installRes.exit_code}: ${installRes.stderr || installRes.stdout}`);
        }
      }
    }

    // 3. Inspect actual processes for running dev server
    let devProc = await findDevServerProcess(sandbox);
    if (!devProc) {
      const launch = await startDevServer(sandbox);
      const headSha = await this.git.getHeadSha(sandbox);
      return {
        status: "ready",
        branch: spec.branch,
        head_sha: headSha,
        dev_process_id: launch.processId,
        dev_process_port: launch.port,
      };
    }

    const headSha = await this.git.getHeadSha(sandbox);
    return {
      status: "ready",
      branch: spec.branch,
      head_sha: headSha,
      dev_process_id: devProc.id,
      dev_process_port: DEV_SERVER_PORT,
    };
  }

  /**
   * Inspects current runtime reality.
   * Observation only: does not wake container or launch processes.
   */
  async inspect(sandbox: ISandbox, defaultBranch = "vibeeasy/dev"): Promise<WorkspaceStatusResult> {
    const devProc = await findDevServerProcess(sandbox);
    const headSha = await this.git.getHeadSha(sandbox);

    return {
      status: devProc ? "ready" : "cold",
      branch: defaultBranch,
      head_sha: headSha,
      dev_process_id: devProc ? devProc.id : null,
      dev_process_port: devProc ? DEV_SERVER_PORT : null,
    };
  }

  /**
   * Checkpoints working tree to vibeeasy/dev.
   */
  async checkpoint(
    sandbox: ISandbox,
    message?: string | undefined,
    gitToken?: string | undefined
  ): Promise<CheckpointResult> {
    return this.git.checkpoint(sandbox, message, gitToken);
  }

  /**
   * Internal lifecycle helper: stops dev server and removes working tree.
   * Used for recovery testing.
   */
  async destroy(sandbox: ISandbox): Promise<void> {
    await stopDevServer(sandbox);
    await runCommand(sandbox, ["rm", "-rf", APP_DIR]);
  }
}
