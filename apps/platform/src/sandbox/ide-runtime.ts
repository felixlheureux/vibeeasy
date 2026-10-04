import type { RuntimeConfig } from "@vibeeasy/config";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import type { Env } from "../env.js";
import { getRuntimeConfig } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type {
  DevelopmentDbRecovery,
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceSourceRuntime,
} from "../ide/runtime.js";
import { type IOperationDeadline, OperationDeadline } from "./deadlines.js";
import { classifySandboxFailure } from "./errors.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import { getDevServerLogs, runCommand } from "./processes.js";
import { getProjectSandbox, type ProjectSandboxStub } from "./runtime.js";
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
      | "publishPreparedCheckpoint"
      | "resumeAfterCheckpoint"
    > = new WorkspaceManager(getRuntimeConfig(env)),
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = getRuntimeConfig(env),
    private readonly developmentDbRecovery?: DevelopmentDbRecovery,
  ) {}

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

  inspect(projectId: string) {
    return this.workspace.inspect(this.sandbox(projectId));
  }

  async ensure(projectId: string, source: WorkspaceSource) {
    const deadline = this.deadline();
    let sandbox: ProjectSandboxStub | undefined;
    let phase: EnsurePhase = "container_admission";
    const attempt = 1;
    let phaseStarted = Date.now();
    try {
      sandbox = this.sandbox(projectId);

      return await this.workspace.ensure(sandbox, source, {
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
            );
            if (observed.status === "ready") return observed;
          } catch {
            reconciliation = "unavailable";
            // Inspection itself may be unavailable; preserve the original outcome.
          }
        }
        targetError = new VibeEasyError("workspace.outcome_unknown", {
          cause: error,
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
  ) {
    const sandbox = this.sandbox(projectId);
    return this.workspace.prepareLocalCheckpoint(
      sandbox,
      source,
      message,
      deadline,
      this.restore(projectId),
    );
  }

  publishPreparedCheckpoint(
    projectId: string,
    sha: string,
    deadline?: IOperationDeadline,
  ) {
    return this.workspace.publishPreparedCheckpoint(
      this.sandbox(projectId),
      sha,
      deadline,
    );
  }

  resumeAfterCheckpoint(
    projectId: string,
    wasRunning: boolean,
    deadline?: IOperationDeadline,
  ) {
    return this.workspace.resumeAfterCheckpoint(
      this.sandbox(projectId),
      wasRunning,
      deadline,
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

  async readFile(projectId: string, source: WorkspaceSource, path: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await this.workspace.prepare(sandbox, source, {
      deadline,
      restoreDevelopmentDb: this.restore(projectId),
    });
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
    await this.workspace.prepare(sandbox, source, {
      deadline,
      restoreDevelopmentDb: this.restore(projectId),
    });
    await writeWorkspaceFile(sandbox, path, bytes, deadline);
  }

  async listFiles(projectId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await this.workspace.prepare(sandbox, source, {
      deadline,
      restoreDevelopmentDb: this.restore(projectId),
    });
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
