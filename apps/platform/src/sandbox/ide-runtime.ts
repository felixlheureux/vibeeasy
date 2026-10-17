import { LOCAL_APP_ORIGIN, type RuntimeConfig } from "@vibeeasy/config";
import {
  formatProjectId,
  parseProjectId,
  VerificationImagePathSchema,
} from "@vibeeasy/contracts";
import type { SourceManifest } from "../development-source/manifest.js";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import type { Env } from "../env.js";
import { getRuntimeConfig } from "../env.js";
import { enrichError, getDiagnosticContext, VibeEasyError } from "../errors.js";
import type {
  DevelopmentDbRecovery,
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceSourceRuntime,
} from "../ide/runtime.js";
import { deriveGeneratedAppAuthSecret } from "../projects/generated-app-auth-secret.js";
import { type IOperationDeadline, OperationDeadline } from "./deadlines.js";
import { classifySandboxFailure } from "./errors.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import { captureNativeOrigin } from "./native-error.js";
import {
  commandInspectionSchema,
  executionEnvironment,
  PROJECT_DIR,
} from "./native-io.js";
import {
  getDevServerLogs,
  runCommand,
  type WorkingAppAuth,
} from "./processes.js";
import {
  cancelProjectCommand,
  getProjectSandbox,
  type ProjectSandboxStub,
  waitForProjectCommand,
} from "./runtime.js";
import type { StagedSourceCapture } from "./source-capture.js";
import { verificationImage } from "./verification-image.js";
import { type EnsurePhase, WorkspaceManager } from "./workspace.js";

/** Cloudflare implementation of the IDE-owned workspace capabilities. */
export class CloudflareWorkspaceRuntime
  implements WorkspaceRuntime, WorkspaceSourceRuntime
{
  constructor(
    private readonly env: Env,
    private readonly sandboxForProject: (
      env: Env,
      projectId: string,
    ) => ProjectSandboxStub = getProjectSandbox,
    private readonly workspace: Pick<
      WorkspaceManager,
      | "inspectReady"
      | "inspect"
      | "ensure"
      | "prepare"
      | "prepareLocalCheckpoint"
      | "resumeAfterCheckpoint"
    > = new WorkspaceManager(getRuntimeConfig(env)),
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = getRuntimeConfig(env),
    private readonly developmentDbRecovery?: DevelopmentDbRecovery,
  ) {}

  private async workingAuth(
    projectId: string,
    source: WorkspaceSource,
  ): Promise<WorkingAppAuth | undefined> {
    if (!source.accountsEnabled) return undefined;
    const root = this.env.VIBEEASY_APP_AUTH_ROOT_SECRET;
    if (!root)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("app_auth_root_missing"),
      });
    const internalId = parseProjectId(formatProjectId(projectId));
    const secret = await deriveGeneratedAppAuthSecret(
      root,
      internalId,
      "working",
    );
    const origin = LOCAL_APP_ORIGIN;
    // Versioned identity fences obsolete roles without persisting secret bytes.
    const identity = Buffer.from(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`working-v4\0${origin}\0${secret}`),
      ),
    ).toString("hex");
    return { secret, origin, identity };
  }

  private restore(projectId: string) {
    return this.developmentDbRecovery
      ? (sourceSha: string, deadline?: IOperationDeadline) =>
          this.developmentDbRecovery?.restore(projectId, sourceSha, deadline) ??
          Promise.resolve()
      : undefined;
  }

  private deadline(): OperationDeadline {
    return new OperationDeadline(
      this.runtimeConfig.operations.defaultOperationTimeoutMs,
      Date.now(),
      this.runtimeConfig.operations,
    );
  }

  private sandbox(projectId: string) {
    return this.sandboxForProject(this.env, projectId);
  }

  /** Source-only read lane: the caller records the server-issued attempt before capture. */
  async captureSourceFiles(
    projectId: string,
    attempt: string,
    generation: string,
    deadlineMs: number,
    baseline: SourceManifest | null = null,
  ) {
    return this.sandbox(projectId).captureSourceFiles(
      attempt,
      generation,
      deadlineMs,
      baseline,
    );
  }

  inspectStagedSource(
    projectId: string,
    attempt: string,
    generation: string,
    deadlineMs: number,
  ) {
    return this.sandbox(projectId).inspectSourceCapture(
      attempt,
      generation,
      deadlineMs,
    );
  }

  openStagedSourceFile(
    projectId: string,
    capture: StagedSourceCapture,
    index: number,
    deadlineMs: number,
  ) {
    return this.sandbox(projectId).openCapturedFile(capture, index, deadlineMs);
  }

  releaseStagedSource(
    projectId: string,
    attempt: string,
    generation: string,
    deadlineMs: number,
  ) {
    return this.sandbox(projectId).releaseSourceCapture(
      attempt,
      generation,
      deadlineMs,
    );
  }

  inspectSourceCapture(projectId: string, operationId: string) {
    return this.sandbox(projectId).inspectSourceBackup(operationId);
  }

  captureSource(
    projectId: string,
    operationId: string,
    message?: string,
    deadline?: IOperationDeadline,
  ) {
    return this.sandbox(projectId).backupSource(
      operationId,
      (deadline ?? this.deadline()).deadlineMs,
      message,
    );
  }

  restoreSource(
    projectId: string,
    record: SourceBackupRecord,
    expectedSha: string,
    deadline?: IOperationDeadline,
  ) {
    return this.sandbox(projectId).restoreSource(
      record,
      expectedSha,
      (deadline ?? this.deadline()).deadlineMs,
    );
  }

  verifySource(
    projectId: string,
    expectedSha: string,
    deadline?: IOperationDeadline,
  ) {
    return this.sandbox(projectId).verifySource(
      expectedSha,
      (deadline ?? this.deadline()).deadlineMs,
    );
  }

  async inspect(projectId: string) {
    try {
      return await this.workspace.inspect(this.sandbox(projectId));
    } catch (cause) {
      enrichError(cause, {
        phase: getDiagnosticContext(cause)?.phase ?? "workspace.observation",
      });
      if (!getDiagnosticContext(cause)?.origin_error_id)
        captureNativeOrigin(cause, this.env, projectId, "observeWorkspace");
      return {
        status: "unknown" as const,
        branch: "vibeeasy/dev",
        head_sha: null,
        dev_process_id: null,
        dev_process_pid: null,
        dev_process_port: null,
        compute: "unknown" as const,
        source: "unknown" as const,
        dev_process: "unknown" as const,
        semantic_process: "unknown" as const,
        command: { status: "unknown" as const },
        observed_at: Date.now(),
        observation_error: "observation_transport_failed",
      };
    }
  }

  async ensure(
    projectId: string,
    source: WorkspaceSource,
    startDevelopmentProcess = false,
  ) {
    const deadline = this.deadline();
    const auth = startDevelopmentProcess
      ? await this.workingAuth(projectId, source)
      : undefined;
    let sandbox: ProjectSandboxStub | undefined;
    let phase: EnsurePhase = "container_admission";
    const attempt = 1;
    let phaseStarted = Date.now();
    try {
      sandbox = this.sandbox(projectId);

      return await this.workspace.ensure(sandbox, source, {
        startDevelopmentProcess,
        auth,
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
        onPhase: (current) => {
          phase = current;
          phaseStarted = Date.now();
        },
      });
    } catch (error) {
      const failure = classifySandboxFailure(error);
      const outcomeUnknown =
        failure.kind === "outcome_unknown" ||
        (error instanceof VibeEasyError &&
          (error.code === "execution.outcome_unknown" ||
            error.code === "workspace.outcome_unknown"));
      let targetError: unknown = error;
      let reconciliation = "not_attempted";
      if (outcomeUnknown) {
        // Process lookup is observational and does not wake stopped compute.
        // Never repeat hydration or install after an admitted call loses contact.
        if (
          startDevelopmentProcess &&
          sandbox &&
          (phase as EnsurePhase) === "dev_server_readiness" &&
          deadline.hasTimeFor(
            this.runtimeConfig.operations.minOperationHeadroomMs,
          )
        ) {
          reconciliation = "not_ready";
          try {
            const observed = await this.workspace.inspectReady(
              this.sandbox(projectId),
              source,
              deadline,
              auth,
            );
            if (observed.status === "ready") return observed;
          } catch (inspection) {
            reconciliation = "unavailable";
            targetError = new AggregateError(
              [
                error,
                enrichError(inspection, {
                  phase: "workspace_ensure.readiness_inspection",
                }),
              ],
              "Workspace preparation and readiness inspection failed",
              { cause: error },
            );
          }
        }
        targetError = new VibeEasyError("workspace.outcome_unknown", {
          cause: targetError,
        });
      }
      throw enrichError(targetError, {
        provider: "cloudflare",
        provider_operation: "sandbox.ensure",
        phase: `workspace_ensure.${phase}`,
        project_id: projectId,
        attempt,
        provider_failure_kind: outcomeUnknown
          ? "outcome_unknown"
          : failure.kind,
        reconciliation_status: reconciliation,
        remaining_ms: Math.max(0, deadline.deadlineMs - Date.now()),
        phase_duration_ms: Math.max(0, Date.now() - phaseStarted),
      });
    }
  }

  async prepareLocalCheckpoint(
    projectId: string,
    source: WorkspaceSource,
    message?: string,
    deadline?: IOperationDeadline,
    recoverSource?: () => Promise<WorkspaceSource>,
  ) {
    const sandbox = this.sandbox(projectId);
    // Warm capture must not require complete cold history: a prepared checkout
    // can finish a new save after a staged first attempt. Only recovery needs
    // the exact current pair, resolved before waking/quiescing.
    if (
      recoverSource &&
      (await sandbox.sourceContinuityRequiresBaseline(
        deadline?.deadlineMs ??
          Date.now() +
            getRuntimeConfig(this.env).operations.checkpointTimeoutMs,
      ))
    )
      source = await recoverSource();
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
        Date.now() + getRuntimeConfig(this.env).operations.checkpointTimeoutMs,
    );
    return this.workspace.prepareLocalCheckpoint(
      sandbox,
      source,
      message,
      deadline,
      this.restore(projectId),
      recoverSource,
    );
  }

  checkpointContinuityPosition(
    projectId: string,
    deadline?: IOperationDeadline,
  ) {
    return this.sandbox(projectId).checkpointContinuityPosition(
      deadline?.deadlineMs ??
        Date.now() + getRuntimeConfig(this.env).operations.checkpointTimeoutMs,
    );
  }

  async coverCheckpointContinuity(
    projectId: string,
    position: { generation: string; activity: number },
    checkpoint: {
      checkpointId: string;
      backupId: string;
      commitSha: string;
      archiveSha256: string;
    },
    deadline?: IOperationDeadline,
  ) {
    try {
      return await this.sandbox(projectId).coverCheckpointContinuity(
        position,
        checkpoint,
        deadline?.deadlineMs ??
          Date.now() +
            getRuntimeConfig(this.env).operations.checkpointTimeoutMs,
      );
    } catch (cause) {
      // A lost reply never causes another coverage write or action replay.
      let covered: boolean;
      try {
        covered = await this.sandbox(projectId).inspectCheckpointCoverage(
          position,
          checkpoint,
        );
      } catch (inspection) {
        throw new AggregateError(
          [
            cause,
            enrichError(inspection, {
              phase: "checkpoint.coverage_inspection",
            }),
          ],
          "Checkpoint coverage and inspection failed",
          { cause },
        );
      }
      if (!covered) throw cause;
      captureNativeOrigin(
        enrichError(cause, {
          phase: "checkpoint.coverage",
          reconciliation_status: "coverage_confirmed",
        }),
        this.env,
        projectId,
        "checkpoint_coverage",
      );
      return true;
    }
  }

  async resumeAfterCheckpoint(
    projectId: string,
    wasRunning: boolean,
    deadline: IOperationDeadline | undefined,
    source: WorkspaceSource,
  ) {
    if (wasRunning && !source)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("checkpoint_resume_context_missing"),
      });
    const auth = wasRunning
      ? await this.workingAuth(projectId, source)
      : undefined;
    return this.workspace.resumeAfterCheckpoint(
      this.sandbox(projectId),
      wasRunning,
      deadline,
      auth,
    );
  }

  async exec(
    projectId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
    limits?: {
      deadlineMs: number;
      commandTimeoutMs: number;
      maxOutputBytes: number;
      headroomMs: number;
    },
  ) {
    const sandbox = this.sandbox(projectId);
    const deadline = limits
      ? OperationDeadline.fromDeadline(
          limits.deadlineMs,
          this.runtimeConfig.operations,
        )
      : this.deadline();
    try {
      await this.workspace.prepare(sandbox, source, {
        dependencies: true,
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
      });
      const headroomMs =
        limits?.headroomMs ??
        this.runtimeConfig.operations.minOperationHeadroomMs;
      deadline.ensureHeadroom(headroomMs + 1);
      const timeoutMs = Math.min(
        limits?.commandTimeoutMs ??
          this.runtimeConfig.workspace.commandTimeoutMs,
        deadline.remainingMs() - headroomMs,
      );
      return await runCommand(sandbox, argv, {
        timeoutMs,
        deadline,
        maxOutputBytes: limits?.maxOutputBytes,
      });
    } catch (error) {
      const targetError =
        classifySandboxFailure(error).kind === "outcome_unknown"
          ? new VibeEasyError("execution.outcome_unknown", {
              cause: error,
            })
          : error;
      throw enrichError(targetError, {
        provider: "cloudflare",
        provider_operation: "sandbox.exec",
        phase: "workspace_exec",
        project_id: projectId,
      });
    }
  }

  async startExec(
    projectId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
    executionId: string,
    limits: {
      deadlineMs: number;
      commandTimeoutMs: number;
      maxOutputBytes: number;
      headroomMs: number;
    },
  ) {
    try {
      const sandbox = this.sandbox(projectId);
      const deadline = OperationDeadline.fromDeadline(
        limits.deadlineMs,
        this.runtimeConfig.operations,
      );
      await this.workspace.prepare(sandbox, source, {
        dependencies: true,
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
      });
      deadline.ensureHeadroom(limits.headroomMs + 1);
      const deadlineMs = Math.min(
        Date.now() + limits.commandTimeoutMs,
        deadline.deadlineMs - limits.headroomMs,
      );
      return commandInspectionSchema.parse(
        await sandbox.startCommand(
          {
            argv,
            cwd: PROJECT_DIR,
            env: executionEnvironment(),
            deadlineMs,
            maxOutputBytes: limits.maxOutputBytes,
          },
          executionId,
        ),
      );
    } catch (error) {
      const targetError =
        classifySandboxFailure(error).kind === "outcome_unknown"
          ? new VibeEasyError("execution.outcome_unknown", { cause: error })
          : error;
      throw enrichError(targetError, {
        provider: "cloudflare",
        provider_operation: "sandbox.startCommand",
        phase: "workspace_exec",
        project_id: projectId,
      });
    }
  }

  async inspectExecution(
    projectId: string,
    executionId: string,
    cursor: { stdoutCursor: number; stderrCursor: number },
    waitMs: number,
    signal?: AbortSignal,
  ) {
    const deadlineMs =
      Date.now() + this.runtimeConfig.workspace.commandInspectionWaitMs + 5_000;
    return waitMs === 0
      ? commandInspectionSchema.parse(
          await this.sandbox(projectId).inspectCommand(
            executionId,
            cursor,
            deadlineMs,
          ),
        )
      : waitForProjectCommand(
          this.env,
          projectId,
          executionId,
          cursor,
          waitMs,
          deadlineMs,
          signal,
        );
  }

  cancelExecution(projectId: string, executionId: string) {
    return cancelProjectCommand(
      this.env,
      projectId,
      executionId,
      Date.now() + this.runtimeConfig.workspace.commandInspectionWaitMs + 5_000,
    );
  }

  async readImage(projectId: string, path: string) {
    const parsed = VerificationImagePathSchema.safeParse(path);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    let bytes: Uint8Array | null;
    try {
      bytes = await this.sandbox(projectId).readVerificationImage(
        parsed.data,
        this.deadline().deadlineMs,
      );
    } catch (cause) {
      if (cause instanceof VibeEasyError) throw cause;
      throw new VibeEasyError("workspace.unavailable", { cause });
    }
    return bytes === null ? null : verificationImage(parsed.data, bytes);
  }

  async readFile(projectId: string, source: WorkspaceSource, path: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await this.workspace.prepare(sandbox, source, { deadline });
    return readWorkspaceFile(sandbox, path, deadline);
  }

  async writeFile(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await this.workspace.prepare(sandbox, source, { deadline });
    await writeWorkspaceFile(sandbox, path, bytes, deadline);
  }

  async listFiles(projectId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await this.workspace.prepare(sandbox, source, { deadline });
    deadline.ensureHeadroom(
      this.runtimeConfig.operations.minOperationHeadroomMs + 1,
    );
    return listWorkspaceFiles(sandbox, path, {
      deadline,
      timeoutMs: Math.min(
        this.runtimeConfig.workspace.commandTimeoutMs,
        deadline.remainingMs() -
          this.runtimeConfig.operations.minOperationHeadroomMs,
      ),
    });
  }

  logs(projectId: string, maxOutputBytes?: number) {
    return getDevServerLogs(this.sandbox(projectId), maxOutputBytes);
  }

  async processes(projectId: string) {
    const sandbox = this.sandbox(projectId);
    const procs = await Promise.all([
      sandbox.inspectRole("dev"),
      sandbox.inspectRole("semantic"),
    ]);
    return procs
      .filter((p) => p !== null)
      .map((p) => ({
        id: p.id,
        pid: p.pid,
        state: p.state,
        command: [...p.command],
        cwd: p.cwd,
      }));
  }
}
