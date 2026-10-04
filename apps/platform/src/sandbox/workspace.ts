import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { MAX_FILE_BYTES } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import { type IOperationDeadline, OperationDeadline } from "./deadlines.js";
import { classifySandboxFailure } from "./errors.js";
import {
  GitManager,
  SOURCE_INITIALIZATION_MARKER,
  type WorkspaceSpec,
} from "./git.js";
import { applyLocalD1Migrations, localD1Fingerprint } from "./local-d1.js";
import type { SandboxIo } from "./native-io.js";
import {
  DEV_SERVER_PORT,
  findDevServerProcess,
  PROJECT_DIR,
  quiesceDevServer,
  requireCommandCompletion,
  runCommand,
  startDevServer,
  waitForRolePort,
} from "./processes.js";

export type WorkspaceSandbox = SandboxIo &
  Pick<
    import("./project-sandbox.js").ProjectSandbox,
    "configureGitAccess" | "inspectGeneration"
  >;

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

export const PREPARED_STATE_SCHEMA_VERSION = 2;
export const RUNTIME_COMPATIBILITY_VERSION = 2;

export async function computeDependencyFingerprint(
  sandbox: WorkspaceSandbox,
  deadline?: IOperationDeadline,
): Promise<string> {
  return computeDependencyFingerprintAt(sandbox, PROJECT_DIR, deadline);
}

async function computeDependencyFingerprintAt(
  sandbox: WorkspaceSandbox,
  directory: string,
  deadline?: IOperationDeadline,
): Promise<string> {
  const parts: string[] = [];
  for (const file of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
  ]) {
    const bytes = await sandbox.readSource(
      `${directory}/${file}`,
      MAX_FILE_BYTES,
      deadline?.deadlineMs ??
        Date.now() + DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs,
    );
    if (bytes !== null)
      parts.push(`${file}:${new TextDecoder().decode(bytes)}`);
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
    sandbox: WorkspaceSandbox,
    repository: string,
    repositoryId: number,
  ): Promise<void> {
    await sandbox.configureGitAccess({
      allowedRepository: repository,
      repositoryId,
    });
  }

  private async preparedState(
    sandbox: WorkspaceSandbox,
    spec: WorkspaceSpec,
    deadlineMs: number,
  ): Promise<{
    dependencies: boolean;
    fingerprint?: string;
    localD1Fingerprint?: string;
  } | null> {
    try {
      const result = await sandbox.readFile(
        WorkspaceManager.preparedMarker,
        MAX_FILE_BYTES,
        deadlineMs,
      );
      if (result === null) return null;
      const parsed = JSON.parse(new TextDecoder().decode(result)) as {
        runtime_generation?: unknown;
        schema_version?: unknown;
        runtime_compatibility_version?: unknown;
        repository?: unknown;
        repository_id?: unknown;
        template_source_ref?: unknown;
        template_version_id?: unknown;
        branch?: unknown;
        dependencies?: unknown;
        dependency_fingerprint?: unknown;
        local_d1_fingerprint?: unknown;
      };
      if (
        parsed.runtime_generation !==
          (await sandbox.inspectGeneration(deadlineMs)) ||
        parsed.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
        parsed.runtime_compatibility_version !==
          RUNTIME_COMPATIBILITY_VERSION ||
        parsed.repository !== spec.repository_full_name ||
        parsed.repository_id !== spec.repository_id ||
        parsed.template_source_ref !== spec.template?.sourceRef ||
        parsed.template_version_id !== spec.template?.versionId ||
        parsed.branch !== spec.branch
      ) {
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("prepared_state_incompatible"),
        });
      }
      return {
        dependencies: parsed.dependencies === true,
        fingerprint:
          typeof parsed.dependency_fingerprint === "string"
            ? parsed.dependency_fingerprint
            : undefined,
        localD1Fingerprint:
          typeof parsed.local_d1_fingerprint === "string" &&
          parsed.local_d1_fingerprint.length > 0
            ? parsed.local_d1_fingerprint
            : undefined,
      };
    } catch (error) {
      if (error instanceof SyntaxError)
        throw new VibeEasyError("workspace.unavailable", { cause: error });
      if (classifySandboxFailure(error).kind === "outcome_unknown")
        throw new VibeEasyError("workspace.outcome_unknown", { cause: error });
      throw error;
    }
  }

  private async writePreparedState(
    sandbox: WorkspaceSandbox,
    spec: WorkspaceSpec,
    dependencies: boolean,
    dependencyFingerprint: string | undefined,
    localD1Fingerprint: string | undefined,
    deadlineMs: number,
  ): Promise<void> {
    await sandbox.writeFile(
      WorkspaceManager.preparedMarker,
      new TextEncoder().encode(
        JSON.stringify({
          runtime_generation: await sandbox.inspectGeneration(deadlineMs),
          schema_version: PREPARED_STATE_SCHEMA_VERSION,
          runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
          repository: spec.repository_full_name,
          repository_id: spec.repository_id,
          template_source_ref: spec.template?.sourceRef,
          template_version_id: spec.template?.versionId,
          branch: spec.branch,
          dependencies,
          dependency_fingerprint: dependencyFingerprint ?? "",
          local_d1_fingerprint: localD1Fingerprint ?? "",
        }),
      ),
      deadlineMs,
    );
  }

  /** Prepare durable source once per physical generation, with a cheap warm path. */
  async prepare(
    sandbox: WorkspaceSandbox,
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
    options.deadline?.ensureHeadroom(2_000);
    const policyStarted = Date.now();
    options.onPhase?.("git_policy");
    if (!spec.template)
      await this.configureGitAccess(
        sandbox,
        spec.repository_full_name,
        spec.repository_id,
      );
    const gitPolicyMs = Date.now() - policyStarted;
    const admissionStarted = Date.now();
    options.onPhase?.("container_admission");
    await sandbox.mkdir("/workspace", options.deadline?.deadlineMs);
    const containerReadyMs = Date.now() - admissionStarted;
    const deadlineMs =
      options.deadline?.deadlineMs ??
      Date.now() + this.runtimeConfig.operations.defaultOperationTimeoutMs;
    const prepared = await this.preparedState(sandbox, spec, deadlineMs);
    const needsDependencies =
      options.dependencies === true ||
      (!prepared && Boolean(options.restoreDevelopmentDb));

    let currentFingerprint: string | undefined;
    let fingerprintMatch = false;
    if (needsDependencies) {
      currentFingerprint = await computeDependencyFingerprint(
        sandbox,
        options.deadline,
      );
      fingerprintMatch =
        Boolean(prepared?.fingerprint) &&
        prepared?.fingerprint === currentFingerprint;
    }

    if (prepared && !needsDependencies) {
      return {
        warm: true,
        devServerRestartRequired: false,
        container_ready_ms: containerReadyMs,
        git_policy_ms: gitPolicyMs,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
      };
    }

    let gitHydrateMs = 0;
    if (!prepared) {
      options.deadline?.ensureHeadroom(2_000);
      const hydrateStarted = Date.now();
      options.onPhase?.("git_hydration");
      await this.git.hydrateWorkspace(sandbox, spec, options.deadline);
      gitHydrateMs = Date.now() - hydrateStarted;
    }

    let devServerRestartRequired = false;
    let dependencyInstallMs = 0;
    if (needsDependencies && (!prepared?.dependencies || !fingerprintMatch)) {
      const pkgCheck = await runCommand(
        sandbox,
        ["test", "-f", `${PROJECT_DIR}/package.json`],
        { deadline: options.deadline },
      );
      requireCommandCompletion(pkgCheck);
      if (![0, 1].includes(pkgCheck.exit_code))
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("workspace_probe_failed"),
        });
      if (pkgCheck.exit_code === 0) {
        const nmCheck = await runCommand(
          sandbox,
          ["test", "-d", `${PROJECT_DIR}/node_modules`],
          { deadline: options.deadline },
        );
        requireCommandCompletion(nmCheck);
        if (![0, 1].includes(nmCheck.exit_code))
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("workspace_probe_failed"),
          });
        if (nmCheck.exit_code !== 0 || !fingerprintMatch) {
          // An install can replace modules used by the live Vite/workerd process.
          // Stop that exact process before changing its runtime inputs.
          await quiesceDevServer(
            sandbox,
            options.deadline?.remainingMs(
              this.runtimeConfig.workspace.devServerReadyTimeoutMs,
            ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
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
            {
              cwd: PROJECT_DIR,
              timeoutMs: installTimeoutMs,
              deadline: options.deadline,
            },
          );
          requireCommandCompletion(installRes);
          if (installRes.exit_code !== 0) {
            throw new Error(
              `pnpm install failed with exit code ${installRes.exit_code}`,
            );
          }
          dependencyInstallMs = Date.now() - installStarted;
          currentFingerprint = await computeDependencyFingerprint(
            sandbox,
            options.deadline,
          );
        }
      }
    }

    if (!prepared && options.restoreDevelopmentDb && !spec.template) {
      const initialization = await sandbox.readFile(
        `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
        MAX_FILE_BYTES,
        deadlineMs,
      );
      if (!initialization)
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("unprepared_existing_checkout"),
        });
      const initial = JSON.parse(new TextDecoder().decode(initialization));
      if (
        initial.repository_full_name !== spec.repository_full_name ||
        initial.repository_id !== spec.repository_id ||
        initial.branch !== spec.branch
      )
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("source_initialization_identity_mismatch"),
        });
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
        ? await computeDependencyFingerprint(sandbox, options.deadline)
        : prepared?.fingerprint);

    let d1Fingerprint: string | null = null;
    if (needsDependencies) {
      d1Fingerprint = await localD1Fingerprint(sandbox, options.deadline);
      if (prepared?.localD1Fingerprint !== (d1Fingerprint ?? undefined)) {
        options.onPhase?.("local_d1_migration");
        if (!devServerRestartRequired) {
          await quiesceDevServer(
            sandbox,
            options.deadline?.remainingMs(
              this.runtimeConfig.workspace.devServerReadyTimeoutMs,
            ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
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
      deadlineMs,
    );
    if (!prepared)
      await sandbox.removeFile(
        `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
        deadlineMs,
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
    sandbox: WorkspaceSandbox,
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
    const devProc = await findDevServerProcess(sandbox, deadline.deadlineMs);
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
      const running = await findDevServerProcess(sandbox, deadline.deadlineMs);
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
      await waitForRolePort(
        sandbox,
        "dev",
        DEV_SERVER_PORT,
        Math.min(
          deadline.deadlineMs,
          Date.now() + this.runtimeConfig.workspace.devServerReadyTimeoutMs,
        ),
      );
      devServerReadyMs = Date.now() - tDevStart;
      devProcessId = devProc.id;
      devProcessPid = devProc.pid;
      devProcessPort = DEV_SERVER_PORT;
    }

    const headSha = await this.git.getHeadSha(sandbox, deadline);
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

  async inspectReady(
    sandbox: WorkspaceSandbox &
      Pick<import("./project-sandbox.js").ProjectSandbox, "observePrepared">,
    spec: WorkspaceSpec,
    deadline: IOperationDeadline,
  ): Promise<WorkspaceStatusResult> {
    const bytes = await sandbox.observePrepared(deadline.deadlineMs);
    if (!bytes)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("prepared_observation_incoherent"),
      });
    const marker = JSON.parse(new TextDecoder().decode(bytes));
    if (
      marker.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
      marker.runtime_compatibility_version !== RUNTIME_COMPATIBILITY_VERSION ||
      marker.repository !== spec.repository_full_name ||
      marker.repository_id !== spec.repository_id ||
      marker.template_source_ref !== spec.template?.sourceRef ||
      marker.template_version_id !== spec.template?.versionId ||
      marker.branch !== spec.branch ||
      marker.dependencies !== true ||
      typeof marker.dependency_fingerprint !== "string" ||
      !/^[0-9a-f]{64}$/.test(marker.dependency_fingerprint) ||
      typeof marker.local_d1_fingerprint !== "string"
    )
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("prepared_observation_incoherent"),
      });
    const state = await this.inspect(sandbox, spec.branch, deadline.deadlineMs);
    const generation = await sandbox.inspectGeneration(deadline.deadlineMs);
    if (!generation || marker.runtime_generation !== generation)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("prepared_generation_changed"),
      });
    return state;
  }

  /**
   * Inspects current runtime reality.
   * Strictly observational: never executes commands and never wakes stopped compute.
   */
  async inspect(
    sandbox: WorkspaceSandbox,
    defaultBranch = "vibeeasy/dev",
    deadlineMs?: number,
  ): Promise<WorkspaceStatusResult> {
    const devProc = await findDevServerProcess(sandbox, deadlineMs);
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
    sandbox: WorkspaceSandbox,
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
    // Checkpoint never hydrates from GitHub. Cold source selection is migrated
    // separately; fail closed during the intermediate, undeployed transition.
    if (
      !(await this.preparedState(
        sandbox,
        source,
        deadline?.deadlineMs ??
          Date.now() + this.runtimeConfig.operations.checkpointTimeoutMs,
      ))
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("checkpoint_source_not_prepared"),
      });
    await sandbox.stopRole(
      "semantic",
      deadline?.deadlineMs ??
        Date.now() + this.runtimeConfig.operations.checkpointTimeoutMs,
    );
    // A failed preparation may leave local D1 partially migrated. Keep the
    // server stopped until a later ensure converges it.
    await this.prepare(sandbox, source, {
      dependencies: true,
      deadline,
      restoreDevelopmentDb,
    });
    deadline?.ensureHeadroom();
    if (
      (await sandbox.inspectRole("semantic", deadline?.deadlineMs))?.state ===
      "running"
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("checkpoint_semantic_writer_running"),
      });
    const commitSha = await this.git.prepareLocalCheckpoint(
      sandbox,
      message,
      deadline,
    );
    return { commitSha, wasRunning };
  }

  publishPreparedCheckpoint(
    sandbox: WorkspaceSandbox & {
      confirmPublication(sourceSha: string): Promise<void>;
    },
    sha: string,
    deadline?: IOperationDeadline,
  ) {
    return this.git.publishPreparedCheckpoint(sandbox, sha, deadline);
  }

  async resumeAfterCheckpoint(
    sandbox: WorkspaceSandbox,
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
