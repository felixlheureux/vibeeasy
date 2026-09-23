import type { ISandbox } from "@cloudflare/sandbox";
import { FileNotFoundError } from "@cloudflare/sandbox/errors";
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
  container_ready_ms: number;
  git_policy_ms: number;
  git_hydrate_ms: number;
  dependency_install_ms: number;
  dev_server_ready_ms: number;
  orchestration_ms: number;
  ensure_total_ms: number;
  warm_path: boolean;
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

  private static readonly preparedMarker = "/workspace/.vibeeasy-prepared.json";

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

  private async preparedState(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
  ): Promise<{ dependencies: boolean } | null> {
    try {
      const result = await sandbox.readFile(WorkspaceManager.preparedMarker, {
        encoding: "utf8",
      });
      const parsed = JSON.parse(result.content) as {
        repository?: unknown;
        repository_id?: unknown;
        branch?: unknown;
        dependencies?: unknown;
      };
      if (
        parsed.repository !== spec.repository_full_name ||
        parsed.repository_id !== spec.repository_id ||
        parsed.branch !== spec.branch
      ) {
        return null;
      }
      return { dependencies: parsed.dependencies === true };
    } catch (error) {
      if (error instanceof FileNotFoundError || error instanceof SyntaxError) {
        return null;
      }
      throw error;
    }
  }

  private async writePreparedState(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    dependencies: boolean,
  ): Promise<void> {
    await sandbox.writeFile(
      WorkspaceManager.preparedMarker,
      JSON.stringify({
        repository: spec.repository_full_name,
        repository_id: spec.repository_id,
        branch: spec.branch,
        dependencies,
      }),
      { encoding: "utf8" },
    );
  }

  /** Prepare durable source once per physical generation, with a cheap warm path. */
  async prepare(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    options: { dependencies?: boolean } = {},
  ): Promise<{
    warm: boolean;
    container_ready_ms: number;
    git_policy_ms: number;
    git_hydrate_ms: number;
    dependency_install_ms: number;
  }> {
    const admissionStarted = Date.now();
    await sandbox.mkdir("/workspace", { recursive: true });
    const containerReadyMs = Date.now() - admissionStarted;
    const prepared = await this.preparedState(sandbox, spec);
    const needsDependencies = options.dependencies === true;
    if (prepared && (!needsDependencies || prepared.dependencies)) {
      return {
        warm: true,
        container_ready_ms: containerReadyMs,
        git_policy_ms: 0,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
      };
    }

    let gitPolicyMs = 0;
    let gitHydrateMs = 0;
    if (!prepared) {
      const policyStarted = Date.now();
      await this.configureGitAccess(
        sandbox,
        spec.repository_full_name,
        spec.repository_id,
      );
      gitPolicyMs = Date.now() - policyStarted;

      const hydrateStarted = Date.now();
      await this.git.hydrateWorkspace(sandbox, spec);
      gitHydrateMs = Date.now() - hydrateStarted;
    }

    let dependencyInstallMs = 0;
    if (needsDependencies && !prepared?.dependencies) {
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
          const installStarted = Date.now();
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
            { cwd: APP_DIR, timeoutMs: 180_000 },
          );
          if (installRes.exit_code !== 0) {
            throw new Error(
              `pnpm install failed with exit code ${installRes.exit_code}: ${installRes.stderr || installRes.stdout}`,
            );
          }
          dependencyInstallMs = Date.now() - installStarted;
        }
      }
    }

    await this.writePreparedState(
      sandbox,
      spec,
      needsDependencies || prepared?.dependencies === true,
    );
    return {
      warm: Boolean(prepared),
      container_ready_ms: containerReadyMs,
      git_policy_ms: gitPolicyMs,
      git_hydrate_ms: gitHydrateMs,
      dependency_install_ms: dependencyInstallMs,
    };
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
    const preparation = await this.prepare(sandbox, spec, {
      dependencies: true,
    });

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
    const measuredMs =
      preparation.container_ready_ms +
      preparation.git_policy_ms +
      preparation.git_hydrate_ms +
      preparation.dependency_install_ms +
      devServerReadyMs;

    return {
      status: "ready",
      branch: spec.branch,
      head_sha: headSha,
      dev_process_id: devProcessId,
      dev_process_pid: devProcessPid,
      dev_process_port: devProcessPort,
      timings_ms: {
        container_ready_ms: preparation.container_ready_ms,
        git_policy_ms: preparation.git_policy_ms,
        git_hydrate_ms: preparation.git_hydrate_ms,
        dependency_install_ms: preparation.dependency_install_ms,
        dev_server_ready_ms: devServerReadyMs,
        orchestration_ms: Math.max(0, ensureTotalMs - measuredMs),
        ensure_total_ms: ensureTotalMs,
        warm_path: preparation.warm,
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
}
