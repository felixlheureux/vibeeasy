import type { ISandbox } from "@cloudflare/sandbox";
import { FileNotFoundError } from "@cloudflare/sandbox/errors";
import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import {
  TEMPLATE_BOOTSTRAP_DIR,
  type TemplateBackupRestorer,
} from "./backup-port.js";
import type { WorkspaceBackupStore } from "./backups.js";
import { OperationDeadline } from "./deadlines.js";
import {
  type CheckpointResult,
  GitManager,
  type WorkspaceSpec,
} from "./git.js";
import {
  DEV_SERVER_PORT,
  findDevServerProcess,
  PROJECT_DIR,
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
  bootstrap_path:
    | "warm"
    | "template"
    | "project_snapshot"
    | "git_fallback"
    | "git";
  template_restore_ms: number;
  project_snapshot_restore_ms: number;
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
  const files = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"];
  for (const file of files) {
    try {
      const res = await sandbox.readFile(`${directory}/${file}`, {
        encoding: "utf8",
      });
      if (res?.content) {
        parts.push(`${file}:${res.content}`);
      }
    } catch {
      // file does not exist, ignore
    }
  }
  const data = new TextEncoder().encode(parts.join("\n"));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class WorkspaceManager {
  private git: GitManager;

  constructor(
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = DEFAULT_RUNTIME_CONFIG,
    private readonly backups?: TemplateBackupRestorer &
      Partial<Pick<WorkspaceBackupStore, "restore" | "create">>,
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
  ): Promise<{ dependencies: boolean; fingerprint?: string } | null> {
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
      }),
      { encoding: "utf8" },
    );
  }

  private async restoreTemplate(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    deadline?: OperationDeadline,
  ): Promise<boolean> {
    const snapshot = spec.template_snapshot;
    if (
      !snapshot ||
      !this.backups ||
      snapshot.runtime_compatibility_version !== RUNTIME_COMPATIBILITY_VERSION
    )
      return false;

    try {
      deadline?.ensureHeadroom(2_000);
      const restored = await this.backups.restoreTemplate(
        sandbox,
        snapshot.backup_handle,
      );
      if (restored.status !== "restored") return false;
      if (
        !(await this.git.attachRestoredTemplate(
          sandbox,
          spec,
          TEMPLATE_BOOTSTRAP_DIR,
        ))
      )
        return false;

      const before = await computeDependencyFingerprintAt(
        sandbox,
        TEMPLATE_BOOTSTRAP_DIR,
      );
      await sandbox.mkdir(PROJECT_DIR, { recursive: true });
      const copy = await runCommand(
        sandbox,
        ["cp", "-a", `${TEMPLATE_BOOTSTRAP_DIR}/.`, `${PROJECT_DIR}/`],
        { timeoutMs: this.runtimeConfig.workspace.commandTimeoutMs },
      );
      if (copy.exit_code !== 0 || copy.timed_out || copy.truncated)
        return false;
      const after = await computeDependencyFingerprint(sandbox);
      if (before !== after) return false;
      const head = await this.git.getHeadSha(sandbox);
      const source = await runCommand(
        sandbox,
        ["git", "status", "--porcelain"],
        {
          cwd: PROJECT_DIR,
        },
      );
      const origin = await runCommand(
        sandbox,
        ["git", "remote", "get-url", "origin"],
        {
          cwd: PROJECT_DIR,
        },
      );
      const stagedHead = await runCommand(
        sandbox,
        ["git", "rev-parse", "HEAD"],
        {
          cwd: TEMPLATE_BOOTSTRAP_DIR,
        },
      );
      return (
        head !== null &&
        head === stagedHead.stdout.trim() &&
        source.exit_code === 0 &&
        !source.timed_out &&
        !source.stdout &&
        !source.truncated &&
        origin.exit_code === 0 &&
        !origin.timed_out &&
        !origin.truncated &&
        stagedHead.exit_code === 0 &&
        !stagedHead.timed_out &&
        !stagedHead.truncated &&
        origin.stdout.trim() ===
          `http://github.com/${spec.repository_full_name}.git`
      );
    } catch {
      // The backup is an optimization. The fixed Project path is cleaned below
      // before ordinary Git hydration; the staged overlay can expire with compute.
      return false;
    }
  }

  private async restoreProjectSnapshot(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    deadline?: OperationDeadline,
  ): Promise<boolean> {
    const snapshot = spec.project_snapshot;
    if (
      !snapshot ||
      !this.backups?.restore ||
      snapshot.runtime_compatibility_version !==
        RUNTIME_COMPATIBILITY_VERSION ||
      !/^[0-9a-f]{40}$/.test(snapshot.source_sha) ||
      !/^[0-9a-f]{64}$/.test(snapshot.dependency_fingerprint)
    )
      return false;
    try {
      deadline?.ensureHeadroom(2_000);
      const remote = await runCommand(
        sandbox,
        [
          "git",
          "ls-remote",
          `http://github.com/${spec.repository_full_name}.git`,
          `refs/heads/${spec.branch}`,
        ],
        { timeoutMs: this.runtimeConfig.workspace.gitOperationTimeoutMs },
      );
      if (
        remote.exit_code !== 0 ||
        remote.timed_out ||
        remote.truncated ||
        remote.stdout.trim() !==
          `${snapshot.source_sha}\trefs/heads/${spec.branch}`
      )
        return false;
      const restored = await this.backups.restore(
        sandbox,
        snapshot.backup_handle,
      );
      if (restored.status !== "restored") return false;
      const checks = await Promise.all([
        runCommand(sandbox, ["git", "rev-parse", "HEAD"], { cwd: PROJECT_DIR }),
        runCommand(sandbox, ["git", "branch", "--show-current"], {
          cwd: PROJECT_DIR,
        }),
        runCommand(sandbox, ["git", "remote", "get-url", "origin"], {
          cwd: PROJECT_DIR,
        }),
        runCommand(sandbox, ["git", "status", "--porcelain"], {
          cwd: PROJECT_DIR,
        }),
        runCommand(sandbox, ["test", "-d", `${PROJECT_DIR}/node_modules`]),
      ]);
      if (
        checks.some(
          (check) =>
            check.exit_code !== 0 || check.timed_out || check.truncated,
        ) ||
        checks[0]?.stdout.trim() !== snapshot.source_sha ||
        checks[1]?.stdout.trim() !== spec.branch ||
        checks[2]?.stdout.trim() !==
          `http://github.com/${spec.repository_full_name}.git` ||
        checks[3]?.stdout.trim() !== "" ||
        (await computeDependencyFingerprint(sandbox)) !==
          snapshot.dependency_fingerprint
      )
        return false;
      const cache = await runCommand(sandbox, [
        "rm",
        "-rf",
        `${PROJECT_DIR}/node_modules/.vite`,
      ]);
      return cache.exit_code === 0 && !cache.timed_out;
    } catch {
      return false;
    }
  }

  /** Prepare durable source once per physical generation, with a cheap warm path. */
  async prepare(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    options: { dependencies?: boolean; deadline?: OperationDeadline } = {},
  ): Promise<{
    warm: boolean;
    container_ready_ms: number;
    git_policy_ms: number;
    git_hydrate_ms: number;
    dependency_install_ms: number;
    bootstrap_path: WorkspaceTimings["bootstrap_path"];
    template_restore_ms: number;
    project_snapshot_restore_ms: number;
  }> {
    const admissionStarted = Date.now();
    await sandbox.mkdir("/workspace", { recursive: true });
    const containerReadyMs = Date.now() - admissionStarted;
    const prepared = await this.preparedState(sandbox, spec);
    const needsDependencies = options.dependencies === true;

    let currentFingerprint: string | undefined;
    let fingerprintMatch = false;
    if (needsDependencies) {
      currentFingerprint = await computeDependencyFingerprint(sandbox);
      fingerprintMatch =
        Boolean(prepared?.fingerprint) &&
        prepared?.fingerprint === currentFingerprint;
    }

    if (
      prepared &&
      (!needsDependencies || (prepared.dependencies && fingerprintMatch))
    ) {
      return {
        warm: true,
        container_ready_ms: containerReadyMs,
        git_policy_ms: 0,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
        bootstrap_path: "warm",
        template_restore_ms: 0,
        project_snapshot_restore_ms: 0,
      };
    }

    let gitPolicyMs = 0;
    let gitHydrateMs = 0;
    let templateRestoreMs = 0;
    let projectSnapshotRestoreMs = 0;
    let bootstrapPath: WorkspaceTimings["bootstrap_path"] = prepared
      ? "warm"
      : "git";
    if (!prepared) {
      options.deadline?.ensureHeadroom(2_000);
      const policyStarted = Date.now();
      await this.configureGitAccess(
        sandbox,
        spec.repository_full_name,
        spec.repository_id,
      );
      gitPolicyMs = Date.now() - policyStarted;

      let restored = false;
      const existingProject =
        spec.template_snapshot || spec.project_snapshot
          ? await runCommand(sandbox, ["test", "-e", PROJECT_DIR])
          : null;
      const attemptedTemplate =
        Boolean(spec.template_snapshot) && existingProject?.exit_code === 1;
      if (attemptedTemplate) {
        const restoreStarted = Date.now();
        restored = await this.restoreTemplate(sandbox, spec, options.deadline);
        templateRestoreMs = Date.now() - restoreStarted;
        bootstrapPath = restored ? "template" : "git_fallback";
      }
      const attemptedProjectSnapshot =
        Boolean(spec.project_snapshot) && existingProject?.exit_code === 1;
      if (attemptedProjectSnapshot) {
        const restoreStarted = Date.now();
        restored = await this.restoreProjectSnapshot(
          sandbox,
          spec,
          options.deadline,
        );
        projectSnapshotRestoreMs = Date.now() - restoreStarted;
        bootstrapPath = restored ? "project_snapshot" : "git_fallback";
      }
      if (!restored) {
        // A failed copy may have left a partial Project tree. This is a fresh
        // generation selected for first bootstrap, so clear only its fixed path.
        if (attemptedTemplate || attemptedProjectSnapshot) {
          const cleanup = await runCommand(sandbox, ["rm", "-rf", PROJECT_DIR]);
          if (cleanup.exit_code !== 0 || cleanup.timed_out)
            throw new Error("Workspace snapshot fallback cleanup failed");
        }
        options.deadline?.ensureHeadroom(2_000);
        const hydrateStarted = Date.now();
        await this.git.hydrateWorkspace(sandbox, spec);
        gitHydrateMs = Date.now() - hydrateStarted;
      }
    }

    let dependencyInstallMs = 0;
    if (
      needsDependencies &&
      bootstrapPath !== "template" &&
      bootstrapPath !== "project_snapshot" &&
      (!prepared?.dependencies || !fingerprintMatch)
    ) {
      const pkgCheck = await runCommand(sandbox, [
        "test",
        "-f",
        `${PROJECT_DIR}/package.json`,
      ]);
      if (pkgCheck.exit_code === 0) {
        const nmCheck = await runCommand(sandbox, [
          "test",
          "-d",
          `${PROJECT_DIR}/node_modules`,
        ]);
        if (nmCheck.exit_code !== 0 || !fingerprintMatch) {
          options.deadline?.ensureHeadroom(5_000);
          const installTimeoutMs = options.deadline
            ? options.deadline.remainingMs(
                this.runtimeConfig.workspace.pnpmInstallTimeoutMs,
              )
            : this.runtimeConfig.workspace.pnpmInstallTimeoutMs;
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
            { cwd: PROJECT_DIR, timeoutMs: installTimeoutMs },
          );
          if (installRes.exit_code !== 0) {
            throw new Error(
              `pnpm install failed with exit code ${installRes.exit_code}: ${installRes.stderr || installRes.stdout}`,
            );
          }
          dependencyInstallMs = Date.now() - installStarted;
          currentFingerprint = await computeDependencyFingerprint(sandbox);
        }
      }
    }

    const finalFingerprint =
      currentFingerprint ??
      (needsDependencies ||
      bootstrapPath === "template" ||
      bootstrapPath === "project_snapshot"
        ? await computeDependencyFingerprint(sandbox)
        : prepared?.fingerprint);

    await this.writePreparedState(
      sandbox,
      spec,
      needsDependencies ||
        bootstrapPath === "template" ||
        bootstrapPath === "project_snapshot" ||
        prepared?.dependencies === true,
      finalFingerprint,
    );
    return {
      warm: Boolean(prepared),
      container_ready_ms: containerReadyMs,
      git_policy_ms: gitPolicyMs,
      git_hydrate_ms: gitHydrateMs,
      dependency_install_ms: dependencyInstallMs,
      bootstrap_path: bootstrapPath,
      template_restore_ms: templateRestoreMs,
      project_snapshot_restore_ms: projectSnapshotRestoreMs,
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
    options: { deadline?: OperationDeadline } = {},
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
    });

    const tDevStart = Date.now();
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
      preparation.template_restore_ms +
      preparation.project_snapshot_restore_ms +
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
        bootstrap_path: preparation.bootstrap_path,
        template_restore_ms: preparation.template_restore_ms,
        project_snapshot_restore_ms: preparation.project_snapshot_restore_ms,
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

  async createCheckpointSnapshot(
    sandbox: ISandbox,
    spec: WorkspaceSpec,
    commitSha: string,
  ): Promise<{
    backup_handle: unknown;
    dependency_fingerprint: string;
    runtime_compatibility_version: number;
  }> {
    if (!this.backups?.create) throw new Error("Workspace backups unavailable");
    await this.prepare(sandbox, spec, { dependencies: true });
    const head = await this.git.getHeadSha(sandbox);
    const status = await runCommand(sandbox, ["git", "status", "--porcelain"], {
      cwd: PROJECT_DIR,
    });
    if (
      head !== commitSha ||
      status.exit_code !== 0 ||
      status.timed_out ||
      status.truncated ||
      status.stdout.trim()
    )
      throw new Error("Checkpoint source changed before snapshot");
    const fingerprint = await computeDependencyFingerprint(sandbox);
    const handle = await this.backups.create(sandbox);
    const after = await runCommand(sandbox, ["git", "status", "--porcelain"], {
      cwd: PROJECT_DIR,
    });
    if (
      (await this.git.getHeadSha(sandbox)) !== commitSha ||
      after.exit_code !== 0 ||
      after.timed_out ||
      after.truncated ||
      after.stdout.trim()
    )
      throw new Error("Checkpoint source changed during snapshot");
    return {
      backup_handle: handle,
      dependency_fingerprint: fingerprint,
      runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
    };
  }
}
