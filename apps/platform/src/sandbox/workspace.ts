import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { MAX_FILE_BYTES } from "@vibeeasy/contracts";
import { enrichError, VibeEasyError } from "../errors.js";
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
  DEV_SERVER_ARGV,
  DEV_SERVER_PORT,
  findDevServerProcess,
  PROJECT_DIR,
  quiesceDevServer,
  requireCommandCompletion,
  runCommand,
  startDevServer,
  type WorkingAppAuth,
  waitForRolePort,
} from "./processes.js";

export type WorkspaceSandbox = SandboxIo &
  Pick<
    import("./project-sandbox.js").ProjectSandbox,
    | "restoreSource"
    | "verifySource"
    | "inspectGeneration"
    | "observePreparedSource"
    | "admitSourceContinuity"
    | "establishSourceContinuity"
  >;

export interface WorkspaceTimings {
  container_ready_ms: number;
  source_hydrate_ms: number;
  dependency_install_ms: number;
  dev_server_ready_ms: number;
  orchestration_ms: number;
  ensure_total_ms: number;
  warm_path: boolean;
}

export interface WorkspaceStatusResult {
  status: "ready" | "cold" | "stopped" | "unknown";
  branch: string;
  head_sha: string | null;
  /** Incomplete passive observation never establishes startup eligibility. */
  observation_failed?: boolean;
  compute?: "cold" | "starting" | "available" | "unknown";
  source?: "ready" | "cold" | "unknown";
  semantic_process?: "running" | "not_running" | "unknown";
  dev_process?: "running" | "not_running" | "unknown";
  command?: { status: "idle" | "active" | "unknown"; execution_id?: string };
  observed_at?: number;
  observation_error?: string;
  source_error?: string;
  dev_process_error?: string;
  semantic_process_error?: string;
  command_error?: string;
  last_execution?: {
    execution_id: string;
    status: "running" | "terminal" | "unavailable" | "saturated" | "unknown";
    command_status?: string;
    activity?: "active" | "settled" | "unknown";
    execution_outcome?: "completed" | "unknown";
    truncated?: boolean;
    reason?: string;
  };
  dev_process_id: string | null;
  dev_process_pid: number | null;
  dev_process_port: number | null;
  timings_ms?: WorkspaceTimings;
}

export type EnsurePhase =
  | "container_admission"
  | "source_hydration"
  | "dependency_install"
  | "development_db_restore"
  | "local_d1_migration"
  | "dev_server_readiness";

export const PREPARED_STATE_SCHEMA_VERSION = 3;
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

  private async preparedState(
    sandbox: WorkspaceSandbox,
    spec: WorkspaceSpec,
    deadlineMs: number,
  ): Promise<{
    dependencies: boolean;
    fingerprint?: string;
    localD1Fingerprint?: string;
    developmentDbRestored: boolean;
    developmentDbRestorePending: boolean;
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
        template_source_ref?: unknown;
        template_version_id?: unknown;
        branch?: unknown;
        dependencies?: unknown;
        dependency_fingerprint?: unknown;
        local_d1_fingerprint?: unknown;
        development_db_restored?: unknown;
        development_db_restore_pending?: unknown;
      };
      if (
        parsed.runtime_generation !==
          (await sandbox.inspectGeneration(deadlineMs)) ||
        parsed.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
        parsed.runtime_compatibility_version !==
          RUNTIME_COMPATIBILITY_VERSION ||
        parsed.template_source_ref !== spec.template?.sourceRef ||
        parsed.template_version_id !== spec.template?.versionId ||
        parsed.branch !== spec.branch ||
        (parsed.development_db_restored !== undefined &&
          typeof parsed.development_db_restored !== "boolean") ||
        (parsed.development_db_restore_pending !== undefined &&
          typeof parsed.development_db_restore_pending !== "boolean") ||
        (parsed.development_db_restore_pending === true &&
          parsed.development_db_restored !== false) ||
        (parsed.dependencies === true &&
          parsed.development_db_restored === false)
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
        // Existing version 3 markers were written only after restore. A
        // dependency-file edit may have since set dependencies to false.
        developmentDbRestored:
          parsed.development_db_restored === true ||
          parsed.development_db_restored === undefined,
        developmentDbRestorePending:
          parsed.development_db_restore_pending === true,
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
    developmentDbRestored: boolean,
    deadlineMs: number,
    developmentDbRestorePending = false,
  ): Promise<void> {
    await sandbox.writeFile(
      WorkspaceManager.preparedMarker,
      new TextEncoder().encode(
        JSON.stringify({
          runtime_generation: await sandbox.inspectGeneration(deadlineMs),
          schema_version: PREPARED_STATE_SCHEMA_VERSION,
          runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
          template_source_ref: spec.template?.sourceRef,
          template_version_id: spec.template?.versionId,
          branch: spec.branch,
          dependencies,
          dependency_fingerprint: dependencyFingerprint ?? "",
          local_d1_fingerprint: localD1Fingerprint ?? "",
          development_db_restored: developmentDbRestored,
          development_db_restore_pending: developmentDbRestorePending,
        }),
      ),
      deadlineMs,
    );
  }

  /** Prepare source and, only when requested, application inputs. */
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
    databaseUsed: boolean;
    devServerRestartRequired: boolean;
    container_ready_ms: number;
    source_hydrate_ms: number;
    dependency_install_ms: number;
  }> {
    options.deadline?.ensureHeadroom(2_000);
    const admissionStarted = Date.now();
    options.onPhase?.("container_admission");
    await sandbox.admitSourceContinuity(
      spec.template.bootstrapAllowed &&
        spec.template.continuityBootstrapAllowed === true,
      spec.checkpoint
        ? {
            ...spec.checkpoint.record,
            commitSha: spec.checkpoint.commitSha,
            checkpointId: spec.checkpoint.checkpointId,
          }
        : null,
      options.deadline?.deadlineMs ??
        Date.now() + this.runtimeConfig.operations.defaultOperationTimeoutMs,
    );
    await sandbox.mkdir("/workspace", options.deadline?.deadlineMs);
    const containerReadyMs = Date.now() - admissionStarted;
    const deadlineMs =
      options.deadline?.deadlineMs ??
      Date.now() + this.runtimeConfig.operations.defaultOperationTimeoutMs;
    const prepared = await this.preparedState(sandbox, spec, deadlineMs);
    if (!prepared && !(await sandbox.exists(PROJECT_DIR, deadlineMs)).exists)
      await sandbox.admitSourceContinuity(
        spec.template.bootstrapAllowed &&
          spec.template.continuityBootstrapAllowed === true,
        spec.checkpoint
          ? {
              ...spec.checkpoint.record,
              commitSha: spec.checkpoint.commitSha,
              checkpointId: spec.checkpoint.checkpointId,
            }
          : null,
        deadlineMs,
        true,
      );
    const needsDependencies = options.dependencies === true;
    if (needsDependencies && prepared?.developmentDbRestorePending)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("development_db_restore_requires_inspection"),
      });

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
      await sandbox.establishSourceContinuity(deadlineMs);
      return {
        warm: true,
        databaseUsed: Boolean(prepared.localD1Fingerprint),
        devServerRestartRequired: false,
        container_ready_ms: containerReadyMs,
        source_hydrate_ms: 0,
        dependency_install_ms: 0,
      };
    }

    let sourceHydrateMs = 0;
    if (!prepared) {
      options.deadline?.ensureHeadroom(2_000);
      const hydrateStarted = Date.now();
      options.onPhase?.("source_hydration");
      await this.git.hydrateWorkspace(sandbox, spec, options.deadline);
      sourceHydrateMs = Date.now() - hydrateStarted;
      // Publish source readiness before install, D1 restore or migration. A
      // failure in any later phase must leave this exact checkout repairable.
      await this.writePreparedState(
        sandbox,
        spec,
        false,
        undefined,
        undefined,
        !spec.checkpoint,
        deadlineMs,
      );
      await sandbox.establishSourceContinuity(deadlineMs);
      if (!needsDependencies)
        return {
          warm: false,
          databaseUsed: false,
          devServerRestartRequired: false,
          container_ready_ms: containerReadyMs,
          source_hydrate_ms: sourceHydrateMs,
          dependency_install_ms: 0,
        };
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

    // Validate exact source before any DB reset/import/migration. Capability is
    // trusted Project context; source only determines whether it is used.
    const d1Fingerprint = needsDependencies
      ? await localD1Fingerprint(sandbox, options.deadline)
      : null;
    if (d1Fingerprint && !spec.databaseEnabled)
      throw new VibeEasyError("project.database_not_enabled");

    let developmentDbRestored =
      prepared?.developmentDbRestored ?? !spec.checkpoint;
    if (
      needsDependencies &&
      !developmentDbRestored &&
      !options.restoreDevelopmentDb
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("development_db_recovery_missing"),
      });
    if (
      needsDependencies &&
      !developmentDbRestored &&
      options.restoreDevelopmentDb &&
      spec.checkpoint
    ) {
      const initialization = await sandbox.readFile(
        `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
        MAX_FILE_BYTES,
        deadlineMs,
      );
      if (
        !initialization ||
        JSON.parse(new TextDecoder().decode(initialization)).commitSha !==
          spec.checkpoint.commitSha
      )
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("source_initialization_identity_mismatch"),
        });
      await this.writePreparedState(
        sandbox,
        spec,
        false,
        undefined,
        undefined,
        false,
        deadlineMs,
        true,
      );
      options.onPhase?.("development_db_restore");
      await options.restoreDevelopmentDb(
        spec.checkpoint.commitSha,
        options.deadline,
      );
      developmentDbRestored = true;
      await this.writePreparedState(
        sandbox,
        spec,
        false,
        undefined,
        undefined,
        true,
        deadlineMs,
      );
    }

    const finalFingerprint =
      currentFingerprint ??
      (needsDependencies
        ? await computeDependencyFingerprint(sandbox, options.deadline)
        : prepared?.fingerprint);

    if (needsDependencies) {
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
      prepared.localD1Fingerprint === (d1Fingerprint ?? undefined) &&
      developmentDbRestored
    ) {
      return {
        warm: true,
        databaseUsed: d1Fingerprint !== null,
        devServerRestartRequired,
        container_ready_ms: containerReadyMs,
        source_hydrate_ms: sourceHydrateMs,
        dependency_install_ms: dependencyInstallMs,
      };
    }

    await this.writePreparedState(
      sandbox,
      spec,
      needsDependencies || prepared?.dependencies === true,
      finalFingerprint,
      d1Fingerprint ?? undefined,
      developmentDbRestored,
      deadlineMs,
    );
    if (developmentDbRestored && spec.checkpoint)
      await sandbox.removeFile(
        `${PROJECT_DIR}/.git/${SOURCE_INITIALIZATION_MARKER}`,
        deadlineMs,
      );
    await sandbox.establishSourceContinuity(deadlineMs);
    return {
      warm: Boolean(prepared),
      databaseUsed: d1Fingerprint !== null,
      devServerRestartRequired,
      container_ready_ms: containerReadyMs,
      source_hydrate_ms: sourceHydrateMs,
      dependency_install_ms: dependencyInstallMs,
    };
  }

  /** Prepare source/dependencies; launch/reuse the managed app only on explicit intent. */
  async ensure(
    sandbox: WorkspaceSandbox,
    spec: WorkspaceSpec,
    options: {
      startDevelopmentProcess?: boolean;
      deadline?: IOperationDeadline;
      auth?: WorkingAppAuth;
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
    const process = options.startDevelopmentProcess
      ? await this.startDevelopmentProcess(
          sandbox,
          preparation,
          deadline,
          options,
        )
      : await findDevServerProcess(sandbox, deadline.deadlineMs);
    const devServerReadyMs = options.startDevelopmentProcess
      ? Date.now() - tDevStart
      : 0;

    const headSha = await this.git.getHeadSha(sandbox, deadline);
    const ensureTotalMs = Date.now() - t0;
    const measuredMs =
      preparation.container_ready_ms +
      preparation.source_hydrate_ms +
      preparation.dependency_install_ms +
      devServerReadyMs;

    return {
      status: "ready",
      branch: spec.branch,
      head_sha: headSha,
      dev_process_id: process?.id ?? null,
      dev_process_pid: process?.pid ?? null,
      dev_process_port: process ? DEV_SERVER_PORT : null,
      timings_ms: {
        container_ready_ms: preparation.container_ready_ms,
        source_hydrate_ms: preparation.source_hydrate_ms,
        dependency_install_ms: preparation.dependency_install_ms,
        dev_server_ready_ms: devServerReadyMs,
        orchestration_ms: Math.max(0, ensureTotalMs - measuredMs),
        ensure_total_ms: ensureTotalMs,
        warm_path: preparation.warm,
      },
    };
  }

  private async startDevelopmentProcess(
    sandbox: WorkspaceSandbox,
    preparation: { devServerRestartRequired: boolean },
    deadline: IOperationDeadline,
    options: {
      auth?: WorkingAppAuth;
      onPhase?: (phase: EnsurePhase) => void;
    },
  ) {
    options.onPhase?.("dev_server_readiness");
    let devProc = await findDevServerProcess(sandbox, deadline.deadlineMs);
    if (devProc && devProc.runtimeIdentity !== options.auth?.identity) {
      await quiesceDevServer(
        sandbox,
        deadline.remainingMs(
          this.runtimeConfig.workspace.devServerReadyTimeoutMs,
        ),
      );
      devProc = null;
    }

    if (!devProc) {
      deadline.ensureHeadroom(3_000);
      const readyTimeoutMs = deadline.remainingMs(
        this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      );
      await startDevServer(sandbox, {
        auth: options.auth,
        timeoutMs: readyTimeoutMs,
      });
      devProc = await findDevServerProcess(sandbox, deadline.deadlineMs);
      if (!devProc)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("dev_server_disappeared_after_readiness"),
        });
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
    }

    return devProc;
  }

  async inspectReady(
    sandbox: WorkspaceSandbox &
      Pick<
        import("./project-sandbox.js").ProjectSandbox,
        "observePrepared" | "observeWorkspace"
      >,
    spec: WorkspaceSpec,
    deadline: IOperationDeadline,
    auth?: WorkingAppAuth,
  ): Promise<WorkspaceStatusResult> {
    const bytes = await sandbox.observePrepared(deadline.deadlineMs);
    if (!bytes)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("prepared_observation_incoherent"),
      });
    const marker = JSON.parse(new TextDecoder().decode(bytes));
    if (
      !marker ||
      typeof marker !== "object" ||
      marker.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
      marker.runtime_compatibility_version !== RUNTIME_COMPATIBILITY_VERSION ||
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
    const role = await findDevServerProcess(sandbox, deadline.deadlineMs);
    if (!role || role.runtimeIdentity !== auth?.identity)
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("dev_runtime_identity_mismatch"),
      });
    const state = await this.inspect(sandbox, spec.branch, deadline.deadlineMs);
    const generation = await sandbox.inspectGeneration(deadline.deadlineMs);
    if (
      state.status !== "ready" ||
      state.observation_failed ||
      state.dev_process_id !== role.id ||
      !generation ||
      marker.runtime_generation !== generation
    )
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("prepared_generation_changed"),
      });
    return state;
  }

  /**
   * Inspects current runtime reality.
   * Strictly observational: only bounded native reads/probes; never wakes stopped compute.
   */
  async inspect(
    sandbox: WorkspaceSandbox &
      Pick<import("./project-sandbox.js").ProjectSandbox, "observeWorkspace">,
    defaultBranch = "vibeeasy/dev",
    deadlineMs?: number,
  ): Promise<WorkspaceStatusResult> {
    const end =
      deadlineMs ?? Date.now() + this.runtimeConfig.workspace.commandTimeoutMs;
    const snapshot = await sandbox.observeWorkspace(end);
    const { compute, source, generation, dev, semantic, command, execution } =
      snapshot;
    const errors = [
      source.error,
      generation.error,
      dev.error,
      semantic.error,
      command.error,
    ].filter((v): v is string => v !== null);
    const devProc =
      dev.value?.state === "running" &&
      dev.value.generation === generation.value &&
      dev.value.cwd === PROJECT_DIR &&
      dev.value.command.join("\0") === DEV_SERVER_ARGV.join("\0")
        ? dev.value
        : null;
    const devError =
      dev.error ??
      (dev.value?.state === "running" && !devProc
        ? dev.value.generation !== generation.value
          ? "dev_role_generation_mismatch"
          : "dev_role_identity_mismatch"
        : null);
    const devState = devError ? "unknown" : devProc ? "running" : "not_running";
    const sourceState =
      source.error || generation.error
        ? "unknown"
        : compute === "cold"
          ? "cold"
          : !source.value
            ? "unknown"
            : "ready";
    const owner = command.value?.owner;
    const lastExecutionId =
      owner?.executionId ?? command.value?.lastExecutionId;
    const semanticError =
      semantic.error ??
      (semantic.value?.state === "running" &&
      semantic.value.generation !== generation.value
        ? "semantic_role_generation_mismatch"
        : null);
    const commandError =
      command.error ??
      (owner?.physicalGeneration &&
      owner.physicalGeneration !== generation.value
        ? "command_generation_mismatch"
        : null);
    const observed: WorkspaceStatusResult = {
      status:
        sourceState === "ready"
          ? "ready"
          : sourceState === "cold"
            ? "cold"
            : "unknown",
      branch: defaultBranch,
      head_sha: null,
      dev_process_id: devProc?.id ?? null,
      dev_process_pid: devProc?.pid ?? null,
      dev_process_port: devProc ? DEV_SERVER_PORT : null,
      compute,
      source: sourceState,
      dev_process: devState,
      semantic_process: semanticError
        ? "unknown"
        : semantic.value?.state === "running"
          ? "running"
          : "not_running",
      command: commandError
        ? { status: "unknown" }
        : owner?.kind === "exec"
          ? {
              status: owner.nativeActivity === "pending" ? "active" : "unknown",
              ...(owner.executionId ? { execution_id: owner.executionId } : {}),
            }
          : { status: "idle" },
      observed_at: snapshot.observedAt,
      ...(errors.length ? { observation_error: errors[0] } : {}),
      ...(source.error || generation.error || sourceState === "unknown"
        ? {
            source_error:
              source.error ?? generation.error ?? "prepared_source_unavailable",
          }
        : {}),
      ...(devError ? { dev_process_error: devError } : {}),
      ...(semanticError ? { semantic_process_error: semanticError } : {}),
      ...(commandError ? { command_error: commandError } : {}),
      ...(lastExecutionId
        ? {
            last_execution: execution.error
              ? {
                  execution_id: lastExecutionId,
                  status: "unknown",
                  reason: execution.error,
                }
              : execution.value
                ? {
                    execution_id: lastExecutionId,
                    status: execution.value.status,
                    command_status: execution.value.commandStatus,
                    activity: execution.value.activity,
                    execution_outcome: execution.value.executionOutcome,
                    truncated: execution.value.truncated,
                  }
                : {
                    execution_id: lastExecutionId,
                    status: "unavailable",
                  },
          }
        : {}),
    };
    const bytes = source.value;
    if (!bytes) return observed;
    const marker = (() => {
      try {
        return JSON.parse(new TextDecoder().decode(bytes));
      } catch (error) {
        enrichError(error, {
          phase: "workspace.observation.source_marker",
        });
        return null;
      }
    })();
    if (
      !marker ||
      typeof marker !== "object" ||
      marker.schema_version !== PREPARED_STATE_SCHEMA_VERSION ||
      marker.runtime_compatibility_version !== RUNTIME_COMPATIBILITY_VERSION ||
      marker.branch !== defaultBranch ||
      typeof marker.template_source_ref !== "string" ||
      !marker.template_source_ref ||
      typeof marker.template_version_id !== "string" ||
      !marker.template_version_id ||
      typeof marker.dependencies !== "boolean" ||
      typeof marker.dependency_fingerprint !== "string" ||
      (marker.dependencies &&
        !/^[0-9a-f]{64}$/.test(marker.dependency_fingerprint)) ||
      typeof marker.local_d1_fingerprint !== "string"
    )
      return {
        ...observed,
        status: "unknown",
        source: "unknown",
        source_error: "prepared_source_marker_incompatible",
        observation_error: "prepared_source_marker_incompatible",
      };
    if (!generation.value || marker.runtime_generation !== generation.value)
      return {
        ...observed,
        status: "unknown",
        source: "unknown",
        source_error: "prepared_source_generation_mismatch",
        observation_error: "prepared_source_generation_mismatch",
      };
    return observed;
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
    recoverSource?: () => Promise<WorkspaceSpec>,
  ) {
    deadline?.ensureHeadroom();
    await sandbox.admitSourceContinuity(
      source.template.bootstrapAllowed &&
        source.template.continuityBootstrapAllowed === true,
      source.checkpoint
        ? {
            ...source.checkpoint.record,
            commitSha: source.checkpoint.commitSha,
            checkpointId: source.checkpoint.checkpointId,
          }
        : null,
      deadline?.deadlineMs ??
        Date.now() + this.runtimeConfig.operations.checkpointTimeoutMs,
    );
    const wasRunning = await quiesceDevServer(
      sandbox,
      deadline?.remainingMs(
        this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
    );
    // Warm capture consumes local source; only absent preparation may select
    // exact durable recovery. Invalid/incompatible markers still fail closed.
    if (
      !(await this.preparedState(
        sandbox,
        source,
        deadline?.deadlineMs ??
          Date.now() + this.runtimeConfig.operations.checkpointTimeoutMs,
      ))
    ) {
      if (
        !recoverSource ||
        (await sandbox.exists(PROJECT_DIR, deadline?.deadlineMs)).exists
      )
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("checkpoint_source_not_prepared"),
        });
      source = await recoverSource();
    }
    try {
      await sandbox.stopRole(
        "semantic",
        deadline?.deadlineMs ??
          Date.now() + this.runtimeConfig.operations.checkpointTimeoutMs,
      );
    } catch (cause) {
      // A rejected stop is not proof that the controlled writer has stopped.
      throw new VibeEasyError("workspace.outcome_unknown", { cause });
    }
    // A failed preparation may leave local D1 partially migrated. Keep the
    // server stopped until a later ensure converges it.
    const preparation = await this.prepare(sandbox, source, {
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
    return { commitSha, wasRunning, databaseUsed: preparation.databaseUsed };
  }

  async resumeAfterCheckpoint(
    sandbox: WorkspaceSandbox,
    wasRunning: boolean,
    deadline?: IOperationDeadline,
    auth?: WorkingAppAuth,
  ) {
    if (wasRunning)
      await startDevServer(sandbox, {
        auth,
        timeoutMs:
          deadline?.remainingMs(
            this.runtimeConfig.workspace.devServerReadyTimeoutMs,
          ) ?? this.runtimeConfig.workspace.devServerReadyTimeoutMs,
      });
  }
}
