import type { ISandbox } from "@cloudflare/sandbox";
import { FileNotFoundError } from "@cloudflare/sandbox/errors";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { enrichError, VibeEasyError } from "../errors.js";
import { type IOperationDeadline, OperationDeadline } from "./deadlines.js";
import { retryPreparation } from "./errors.js";
import { GitManager, type WorkspaceSpec } from "./git.js";
import { applyLocalD1Migrations, localD1Fingerprint } from "./local-d1.js";
import {
  DEV_SERVER_PORT,
  findDevServerProcess,
  PROJECT_DIR,
  quiesceDevServer,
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

export type EnsurePhase =
  | "container_admission"
  | "git_policy"
  | "git_hydration"
  | "dependency_install"
  | "development_db_restore"
  | "local_d1_migration"
  | "dev_server_readiness";

export const PREPARED_STATE_SCHEMA_VERSION = 1;
export const RUNTIME_COMPATIBILITY_VERSION = 1;

export async function computeDependencyFingerprint(
  sandbox: ISandbox,
): Promise<string> {
  return computeDependencyFingerprintAt(sandbox, PROJECT_DIR);
}

async function computeDependencyFingerprintAt(
  sandbox: ISandbox,
  directory: string,
): Promise<string> {
  const parts: string[] = [];
  for (const file of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
  ]) {
    try {
      const res = await sandbox.readFile(`${directory}/${file}`, {
        encoding: "utf8",
      });
      if (res?.content) parts.push(`${file}:${res.content}`);
    } catch (error) {
      if (
        !(error instanceof FileNotFoundError) &&
        !(error instanceof Error && error.message.includes("File not found"))
      )
        throw error;
    }
  }
  const data = new TextEncoder().encode(parts.join("\n"));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export class WorkspaceManager {
  private git: GitManager;

  constructor(
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = DEFAULT_RUNTIME_CONFIG,
  ) {
    this.git = new GitManager(runtimeConfig.workspace);
  }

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
  ): Promise<{
    dependencies: boolean;
    fingerprint?: string;
    localD1Fingerprint?: string;
  } | null> {
    try {
      const result = await sandbox.readFile(WorkspaceManager.preparedMarker, {
        encoding: "utf8",
      });
      const parsed = JSON.parse(result.content) as {
        schema_version?: unknown;
        runtime_compatibility_version?: unknown;
        repository?: unknown;
        repository_id?: unknown;
        branch?: unknown;
        dependencies?: unknown;
        dependency_fingerprint?: unknown;
        local_d1_fingerprint?: unknown;
      };
      if (
        parsed.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
        parsed.runtime_compatibility_version !==
          RUNTIME_COMPATIBILITY_VERSION ||
        parsed.repository !== spec.repository_full_name ||
        parsed.repository_id !== spec.repository_id ||
        parsed.branch !== spec.branch
      ) {
        return null;
      }
      return {
        dependencies: parsed.dependencies === true,
        fingerprint:
          typeof parsed.dependency_fingerprint === "string"
            ? parsed.dependency_fingerprint
            : undefined,
        localD1Fingerprint:
          typeof parsed.local_d1_fingerprint === "string"
            ? parsed.local_d1_fingerprint
            : undefined,
      };
    } catch (error) {
      if (
        error instanceof FileNotFoundError ||
        (error instanceof Error &&
          (error.name === "FileNotFoundError" ||
            error.message.includes("File not found") ||
            error.message.includes("ENOENT"))) ||
        error instanceof SyntaxError
      ) {
        return null;
      }
      throw error;
    }
  }

  private async writePreparedState(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    dependencies: boolean,
    dependencyFingerprint?: string,
    localD1Fingerprint?: string,
  ): Promise<void> {
    await sandbox.writeFile(
      WorkspaceManager.preparedMarker,
      JSON.stringify({
        schema_version: PREPARED_STATE_SCHEMA_VERSION,
        runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
        repository: spec.repository_full_name,
        repository_id: spec.repository_id,
        branch: spec.branch,
        dependencies,
        dependency_fingerprint: dependencyFingerprint ?? "",
        local_d1_fingerprint: localD1Fingerprint ?? "",
      }),
      { encoding: "utf8" },
    );
  }

  /** Prepare durable source once per physical generation, with a cheap warm path. */
  async prepare(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    options: {
      dependencies?: boolean;
      deadline?: IOperationDeadline;
      onPhase?: (phase: EnsurePhase) => void;
      restoreDevelopmentDb?: (
        remoteSha: string,
        deadline?: IOperationDeadline,
      ) => Promise<void>;
    } = {},
  ): Promise<{
    warm: boolean;
    devServerRestartRequired: boolean;
    container_ready_ms: number;
    git_policy_ms: number;
    git_hydrate_ms: number;
    dependency_install_ms: number;
  }> {
    const admissionStarted = Date.now();
    options.onPhase?.("container_admission");
    try {
      await sandbox.mkdir("/workspace", { recursive: true });
    } catch (error) {
      // The pinned SDK can expose its control-connection timeout as a raw
      // AbortError. Only admission's idempotent mkdir has run here: source
      // hydration, dependency installation and caller work have not started.
      if (error instanceof Error && error.name === "AbortError") {
        throw enrichError(
          new VibeEasyError("workspace.unavailable", { cause: error }),
          {
            provider: "cloudflare",
            provider_operation: "sandbox.mkdir",
            phase: "workspace_prepare.container_admission",
          },
        );
      }
      throw error;
    }
    const containerReadyMs = Date.now() - admissionStarted;
    const prepared = await this.preparedState(sandbox, spec);
    const needsDependencies =
      options.dependencies === true ||
      (!prepared && Boolean(options.restoreDevelopmentDb));

    let currentFingerprint: string | undefined;
    let fingerprintMatch = false;
    if (needsDependencies) {
      currentFingerprint = await computeDependencyFingerprint(sandbox);
      fingerprintMatch =
        Boolean(prepared?.fingerprint) &&
        prepared?.fingerprint === currentFingerprint;
    }

    if (prepared && !needsDependencies) {
      return {
        warm: true,
        devServerRestartRequired: false,
        container_ready_ms: containerReadyMs,
        git_policy_ms: 0,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
      };
    }

    let gitPolicyMs = 0;
    let gitHydrateMs = 0;
    if (!prepared) {
      options.deadline?.ensureHeadroom(2_000);
      const policyStarted = Date.now();
      options.onPhase?.("git_policy");
      await this.configureGitAccess(
        sandbox,
        spec.repository_full_name,
        spec.repository_id,
      );
      gitPolicyMs = Date.now() - policyStarted;

      options.deadline?.ensureHeadroom(2_000);
      const hydrateStarted = Date.now();
      options.onPhase?.("git_hydration");
      await this.git.hydrateWorkspace(sandbox, spec, options.deadline);
      gitHydrateMs = Date.now() - hydrateStarted;
    }

    let devServerRestartRequired = false;
    let dependencyInstallMs = 0;
    if (needsDependencies && (!prepared?.dependencies || !fingerprintMatch)) {
      const pkgCheck = await runCommand(sandbox, [
        "test",
        "-f",
        `${PROJECT_DIR}/package.json`,
      ]);
      if (pkgCheck.timed_out) {
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("workspace_command_timed_out"),
        });
      }
      if (pkgCheck.exit_code === 0) {
        const nmCheck = await runCommand(sandbox, [
          "test",
          "-d",
          `${PROJECT_DIR}/node_modules`,
        ]);
        if (nmCheck.timed_out) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("workspace_command_timed_out"),
          });
        }
        if (nmCheck.exit_code !== 0 || !fingerprintMatch) {
          // An install can replace modules used by the live Vite/workerd process.
          // Stop that exact process before changing its runtime inputs.
          await quiesceDevServer(
            sandbox,
            this.runtimeConfig.workspace.devServerReadyTimeoutMs,
          );
          devServerRestartRequired = true;
          options.deadline?.ensureHeadroom(5_000);
          const installTimeoutMs = options.deadline
            ? options.deadline.remainingMs(
                this.runtimeConfig.workspace.pnpmInstallTimeoutMs,
              )
            : this.runtimeConfig.workspace.pnpmInstallTimeoutMs;
          const installStarted = Date.now();
          options.onPhase?.("dependency_install");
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
            { cwd: PROJECT_DIR, timeoutMs: installTimeoutMs },
          );
          if (installRes.timed_out) {
            throw new VibeEasyError("workspace.outcome_unknown", {
              cause: new Error("workspace_command_timed_out"),
            });
          }
          if (installRes.exit_code !== 0) {
            throw new Error(
              `pnpm install failed with exit code ${installRes.exit_code}`,
            );
          }
          dependencyInstallMs = Date.now() - installStarted;
          currentFingerprint = await computeDependencyFingerprint(sandbox);
        }
      }
    }

    if (!prepared && options.restoreDevelopmentDb) {
      options.onPhase?.("development_db_restore");
      const remoteSha = await this.git.getHydratedRemoteSha(
        sandbox,
        spec.branch,
        options.deadline,
      );
      await options.restoreDevelopmentDb(remoteSha, options.deadline);
    }

    const finalFingerprint =
      currentFingerprint ??
      (needsDependencies
        ? await computeDependencyFingerprint(sandbox)
        : prepared?.fingerprint);

    let d1Fingerprint: string | null = null;
    if (needsDependencies) {
      d1Fingerprint = await localD1Fingerprint(sandbox, options.deadline);
      if (prepared?.localD1Fingerprint !== (d1Fingerprint ?? undefined)) {
        options.onPhase?.("local_d1_migration");
        if (!devServerRestartRequired) {
          await quiesceDevServer(
            sandbox,
            this.runtimeConfig.workspace.devServerReadyTimeoutMs,
          );
        }
        devServerRestartRequired = true;
        if (d1Fingerprint) {
          await applyLocalD1Migrations(sandbox, options.deadline);
        }
      }
    }

    if (
      prepared?.dependencies &&
      fingerprintMatch &&
      prepared.localD1Fingerprint === (d1Fingerprint ?? undefined)
    ) {
      return {
        warm: true,
        devServerRestartRequired,
        container_ready_ms: containerReadyMs,
        git_policy_ms: gitPolicyMs,
        git_hydrate_ms: gitHydrateMs,
        dependency_install_ms: dependencyInstallMs,
      };
    }

    await this.writePreparedState(
      sandbox,
      spec,
      needsDependencies || prepared?.dependencies === true,
      finalFingerprint,
      d1Fingerprint ?? undefined,
    );
    return {
      warm: Boolean(prepared),
      devServerRestartRequired,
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
    options: {
      deadline?: IOperationDeadline;
      onPhase?: (phase: EnsurePhase) => void;
      restoreDevelopmentDb?: (
        remoteSha: string,
        deadline?: IOperationDeadline,
      ) => Promise<void>;
    } = {},
  ): Promise<WorkspaceStatusResult> {
    const deadline =
      options.deadline ??
      new OperationDeadline(
        this.runtimeConfig.operations.defaultOperationTimeoutMs,
        Date.now(),
        this.runtimeConfig.operations,
      );
    const t0 = Date.now();
    const preparation = await this.prepare(sandbox, spec, {
      dependencies: true,
      deadline,
      onPhase: options.onPhase,
      restoreDevelopmentDb: options.restoreDevelopmentDb,
    });

    const tDevStart = Date.now();
    options.onPhase?.("dev_server_readiness");
    const devProc = await findDevServerProcess(sandbox);
    let devServerReadyMs = 0;
    let devProcessId: string | null = null;
    let devProcessPid: number | null = null;
    let devProcessPort: number = DEV_SERVER_PORT;

    if (!devProc) {
      deadline.ensureHeadroom(3_000);
      const readyTimeoutMs = deadline.remainingMs(
        this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      );
      const launch = await startDevServer(sandbox, {
        timeoutMs: readyTimeoutMs,
      });
      const running = await findDevServerProcess(sandbox);
      devServerReadyMs = Date.now() - tDevStart;
      devProcessId = launch.processId;
      devProcessPid = running ? running.pid : null;
      devProcessPort = launch.port;
    } else {
      if (preparation.devServerRestartRequired) {
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("dev_server_survived_runtime_invalidation"),
        });
      }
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

  async prepareLocalCheckpoint(
    sandbox: ISandbox,
    source: WorkspaceSpec,
    message?: string,
    deadline?: IOperationDeadline,
    restoreDevelopmentDb?: (
      remoteSha: string,
      deadline?: IOperationDeadline,
    ) => Promise<void>,
  ) {
    deadline?.ensureHeadroom();
    const wasRunning = await quiesceDevServer(
      sandbox,
      deadline?.remainingMs(
        this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
    );
    // A failed preparation may leave local D1 partially migrated. Keep the
    // server stopped until a later ensure converges it.
    await retryPreparation(() =>
      this.prepare(sandbox, source, {
        dependencies: true,
        deadline,
        restoreDevelopmentDb,
      }),
    );
    deadline?.ensureHeadroom();
    const commitSha = await this.git.prepareLocalCheckpoint(
      sandbox,
      message,
      deadline,
    );
    return { commitSha, wasRunning };
  }

  publishPreparedCheckpoint(
    sandbox: ISandbox,
    sha: string,
    deadline?: IOperationDeadline,
  ) {
    return this.git.publishPreparedCheckpoint(sandbox, sha, deadline);
  }

  async resumeAfterCheckpoint(
    sandbox: ISandbox,
    wasRunning: boolean,
    deadline?: IOperationDeadline,
  ) {
    if (wasRunning)
      await startDevServer(sandbox, {
        timeoutMs:
          deadline?.remainingMs(
            this.runtimeConfig.workspace.devServerReadyTimeoutMs,
          ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      });
  }
}
