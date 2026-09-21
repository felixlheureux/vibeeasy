import type { ISandbox } from "@cloudflare/sandbox";
import {
  type CheckpointResult,
  GitManager,
  type WorkspaceSpec,
} from "./git.js";
import {
  APP_DIR,
  DEV_SERVER_PORT,
  findDevServerProcess,
  runCommand,
  startDevServer,
} from "./processes.js";

export interface WorkspaceTimings {
  git_hydrate_ms: number;
  dependency_install_ms: number;
  dev_server_ready_ms: number;
  ensure_total_ms: number;
}

export interface WorkspaceStatusResult {
  status: "ready" | "cold" | "stopped";
  branch: string;
  head_sha: string | null;
  dev_process_id: string | null;
  dev_process_pid: number | null;
  dev_process_port: number | null;
  timings_ms?: WorkspaceTimings;
}

export class WorkspaceManager {
  private git = new GitManager();

  private async configureGitAccess(
    sandbox: ISandbox,
    repository: string,
    repositoryId: number,
  ): Promise<void> {
    const outbound = sandbox as ISandbox & {
      setOutboundByHost?: (
        host: string,
        handler: string,
        params: { allowedRepository: string; repositoryId: number },
      ) => Promise<void>;
    };
    if (!outbound.setOutboundByHost) {
      throw new Error("Sandbox outbound Git policy is unavailable");
    }
    await outbound.setOutboundByHost("github.com", "authenticatedGithub", {
      allowedRepository: repository,
      repositoryId,
    });
  }

  /**
   * Dedicated hydration primitive: guarantees working tree is cloned and on the expected branch.
   * Does NOT start dev server or install dependencies.
   */
  async hydrate(sandbox: ISandbox, spec: WorkspaceSpec): Promise<void> {
    await this.configureGitAccess(
      sandbox,
      spec.repository_full_name,
      spec.repository_id,
    );
    await this.git.hydrateWorkspace(sandbox, spec);
  }

  /**
   * Ensures the entire development sandbox:
   * 1. Hydrates Git repository
   * 2. Runs pnpm install --prefer-offline --frozen-lockfile --store-dir /pnpm/store if node_modules missing
   * 3. Discovers or launches pnpm dev
   * 4. Verifies port 5173 is open and responding
   * Measures and returns truthful phase timings.
   */
  async ensure(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
  ): Promise<WorkspaceStatusResult> {
    const t0 = Date.now();
    await this.configureGitAccess(
      sandbox,
      spec.repository_full_name,
      spec.repository_id,
    );

    // 1. Hydrate Git checkout (may include cold container allocation)
    const tHydrateStart = Date.now();
    await this.git.hydrateWorkspace(sandbox, spec);
    const gitHydrateMs = Date.now() - tHydrateStart;

    // 2. Install dependencies if package.json exists and node_modules does not
    let depInstallMs = 0;
    const pkgCheck = await runCommand(sandbox, [
      "test",
      "-f",
      `${APP_DIR}/package.json`,
    ]);
    if (pkgCheck.exit_code === 0) {
      const nmCheck = await runCommand(sandbox, [
        "test",
        "-d",
        `${APP_DIR}/node_modules`,
      ]);
      if (nmCheck.exit_code !== 0) {
        const tInstallStart = Date.now();
        const installRes = await runCommand(
          sandbox,
          [
            "pnpm",
            "install",
            "--prefer-offline",
            "--frozen-lockfile",
            "--store-dir",
            "/pnpm/store",
          ],
          {
            cwd: APP_DIR,
            timeoutMs: 180_000,
          },
        );
        if (installRes.exit_code !== 0) {
          throw new Error(
            `pnpm install failed with exit code ${installRes.exit_code}: ${installRes.stderr || installRes.stdout}`,
          );
        }
        depInstallMs = Date.now() - tInstallStart;
      }
    }

    // 3. Inspect actual processes for running dev server
    const tDevStart = Date.now();
    const devProc = await findDevServerProcess(sandbox);
    let devServerReadyMs = 0;
    let devProcessId: string | null = null;
    let devProcessPid: number | null = null;
    let devProcessPort: number = DEV_SERVER_PORT;

    if (!devProc) {
      const launch = await startDevServer(sandbox);
      const running = await findDevServerProcess(sandbox);
      devServerReadyMs = Date.now() - tDevStart;
      devProcessId = launch.processId;
      devProcessPid = running ? running.pid : null;
      devProcessPort = launch.port;
    } else {
      devServerReadyMs = Date.now() - tDevStart;
      devProcessId = devProc.id;
      devProcessPid = devProc.pid;
      devProcessPort = DEV_SERVER_PORT;
    }

    const headSha = await this.git.getHeadSha(sandbox);
    const ensureTotalMs = Date.now() - t0;

    return {
      status: "ready",
      branch: spec.branch,
      head_sha: headSha,
      dev_process_id: devProcessId,
      dev_process_pid: devProcessPid,
      dev_process_port: devProcessPort,
      timings_ms: {
        git_hydrate_ms: gitHydrateMs,
        dependency_install_ms: depInstallMs,
        dev_server_ready_ms: devServerReadyMs,
        ensure_total_ms: ensureTotalMs,
      },
    };
  }

  /**
   * Inspects current runtime reality.
   * Strictly observational: never executes commands and never wakes stopped compute.
   */
  async inspect(
    sandbox: ISandbox,
    defaultBranch = "vibeeasy/dev",
  ): Promise<WorkspaceStatusResult> {
    const devProc = await findDevServerProcess(sandbox);
    if (!devProc) {
      return {
        status: "cold",
        branch: defaultBranch,
        head_sha: null,
        dev_process_id: null,
        dev_process_pid: null,
        dev_process_port: null,
      };
    }

    return {
      status: "ready",
      branch: defaultBranch,
      head_sha: null,
      dev_process_id: devProc.id,
      dev_process_pid: devProc.pid,
      dev_process_port: DEV_SERVER_PORT,
    };
  }

  /**
   * Checkpoints working tree to vibeeasy/dev.
   */
  async checkpoint(
    sandbox: ISandbox,
    message?: string | undefined,
  ): Promise<CheckpointResult> {
    return this.git.checkpoint(sandbox, message);
  }

  /**
   * Directly destroys physical sandbox compute, container, processes, and state.
   */
  async destroy(sandbox: ISandbox): Promise<void> {
    await (sandbox as any).destroy();
  }
}
