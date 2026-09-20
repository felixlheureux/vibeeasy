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
  dev_process_pid: number | null;
  dev_process_port: number | null;
}

const allowedRepoMap = new WeakMap<ISandbox, string>();
const containerIdToAllowedRepo = new Map<string, string>();

export function setSandboxAllowedRepository(sandbox: ISandbox, repoFullName: string): void {
  allowedRepoMap.set(sandbox, repoFullName);
  const id = (sandbox as any).id?.toString?.() || (sandbox as any).containerId;
  if (id) {
    containerIdToAllowedRepo.set(String(id), repoFullName);
  }
}

export function getSandboxAllowedRepository(sandbox: ISandbox): string | undefined {
  return allowedRepoMap.get(sandbox);
}

export function getSandboxAllowedRepositoryById(containerId: string): string | undefined {
  return containerIdToAllowedRepo.get(containerId);
}

export class WorkspaceManager {
  private git = new GitManager();

  /**
   * Dedicated hydration primitive: guarantees working tree is cloned and on the expected branch.
   * Does NOT start dev server or install dependencies.
   */
  async hydrate(
    sandbox: ISandbox,
    spec: WorkspaceSpec
  ): Promise<void> {
    setSandboxAllowedRepository(sandbox, spec.repository_full_name);
    if (typeof (sandbox as any).setOutboundByHost === "function") {
      await (sandbox as any).setOutboundByHost("github.com", "authenticatedGithub", {
        allowedRepository: spec.repository_full_name,
      });
    }
    await this.git.hydrateWorkspace(sandbox, spec);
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
    spec: WorkspaceSpec
  ): Promise<WorkspaceStatusResult> {
    setSandboxAllowedRepository(sandbox, spec.repository_full_name);
    if (typeof (sandbox as any).setOutboundByHost === "function") {
      await (sandbox as any).setOutboundByHost("github.com", "authenticatedGithub", {
        allowedRepository: spec.repository_full_name,
      });
    }

    // 1. Hydrate Git checkout
    await this.git.hydrateWorkspace(sandbox, spec);

    // 2. Install dependencies if package.json exists and node_modules does not
    const pkgCheck = await runCommand(sandbox, ["test", "-f", `${APP_DIR}/package.json`]);
    if (pkgCheck.exit_code === 0) {
      const nmCheck = await runCommand(sandbox, ["test", "-d", `${APP_DIR}/node_modules`]);
      if (nmCheck.exit_code !== 0) {
        const installRes = await runCommand(sandbox, ["pnpm", "install", "--frozen-lockfile"], {
          cwd: APP_DIR,
          timeoutMs: 180_000,
        });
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
      const running = await findDevServerProcess(sandbox);
      return {
        status: "ready",
        branch: spec.branch,
        head_sha: headSha,
        dev_process_id: launch.processId,
        dev_process_pid: running ? running.pid : null,
        dev_process_port: launch.port,
      };
    }

    const headSha = await this.git.getHeadSha(sandbox);
    return {
      status: "ready",
      branch: spec.branch,
      head_sha: headSha,
      dev_process_id: devProc.id,
      dev_process_pid: devProc.pid,
      dev_process_port: DEV_SERVER_PORT,
    };
  }

  /**
   * Inspects current runtime reality.
   * Strictly observational: never executes commands and never wakes stopped compute.
   */
  async inspect(sandbox: ISandbox, defaultBranch = "vibeeasy/dev"): Promise<WorkspaceStatusResult> {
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
    message?: string | undefined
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
