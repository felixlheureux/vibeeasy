import type { RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { getRuntimeConfig } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type {
  DevelopmentDbRecovery,
  WorkspaceRuntime,
  WorkspaceSource,
} from "../ide/runtime.js";
import { type IOperationDeadline, OperationDeadline } from "./deadlines.js";
import {
  classifySandboxFailure,
  containerUnavailableReason,
  retryPreparation,
} from "./errors.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import { getDevServerLogs, runCommand } from "./processes.js";
import { getSandboxInstance, type SandboxInstance } from "./runtime.js";
import { type EnsurePhase, WorkspaceManager } from "./workspace.js";

/** Cloudflare implementation of the IDE-owned workspace capabilities. */
export class CloudflareWorkspaceRuntime implements WorkspaceRuntime {
  constructor(
    private readonly env: Env,
    private readonly sandboxForProject: (
      env: Env,
      projectId: string,
    ) => SandboxInstance = getSandboxInstance,
    private readonly workspace: Pick<
      WorkspaceManager,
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
      ? (remoteSha: string, deadline?: IOperationDeadline) =>
          this.developmentDbRecovery?.restore(projectId, remoteSha, deadline) ??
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

  inspect(projectId: string) {
    return this.workspace.inspect(this.sandbox(projectId));
  }

  async ensure(projectId: string, source: WorkspaceSource) {
    const deadline = this.deadline();
    let sandbox: SandboxInstance | undefined;
    let phase: EnsurePhase = "container_admission";
    let attempt = 1;
    let phaseStarted = Date.now();
    try {
      sandbox = this.sandbox(projectId);
      const currentSandbox = sandbox;
      return await retryPreparation(
        () =>
          this.workspace.ensure(currentSandbox, source, {
            deadline,
            restoreDevelopmentDb: this.restore(projectId),
            onPhase: (current) => {
              phase = current;
              phaseStarted = Date.now();
            },
          }),
        {
          hasTimeFor: (ms) => deadline.hasTimeFor(ms),
          minHeadroomMs: this.runtimeConfig.operations.minOperationHeadroomMs,
          onAttempt: (current) => {
            attempt = current;
            phase = "container_admission";
            phaseStarted = Date.now();
          },
        },
      );
    } catch (error) {
      const failure = classifySandboxFailure(error);
      const outcomeUnknown =
        failure.kind === "outcome_unknown" ||
        (error instanceof VibeEasyError &&
          (error.code === "execution.outcome_unknown" ||
            error.code === "workspace.outcome_unknown"));
      let targetError: unknown = error;
      if (failure.kind === "not_started") {
        targetError = new VibeEasyError("workspace.unavailable", {
          cause: error,
        });
      } else if (outcomeUnknown) {
        // Process lookup is observational and does not wake stopped compute.
        // Never repeat hydration or install after an admitted call loses contact.
        if (sandbox && (phase as EnsurePhase) !== "development_db_restore") {
          try {
            const observed = await this.workspace.inspect(
              sandbox,
              source.branch,
            );
            if (observed.status === "ready") return observed;
          } catch {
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
        sandbox_reason:
          failure.kind === "not_started"
            ? containerUnavailableReason(error)
            : undefined,
        retry_after_ms:
          failure.kind === "not_started" &&
          Number.isInteger(failure.retryAfterMs) &&
          failure.retryAfterMs !== undefined &&
          failure.retryAfterMs >= 0 &&
          failure.retryAfterMs <= 300_000
            ? failure.retryAfterMs
            : undefined,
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
      await retryPreparation(() =>
        this.workspace.prepare(sandbox, source, {
          deadline,
          restoreDevelopmentDb: this.restore(projectId),
        }),
      );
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
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, {
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
      }),
    );
    return readWorkspaceFile(sandbox, path);
  }

  async writeFile(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, {
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
      }),
    );
    await writeWorkspaceFile(sandbox, path, bytes);
  }

  async listFiles(projectId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = this.deadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, {
        deadline,
        restoreDevelopmentDb: this.restore(projectId),
      }),
    );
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
    const procs = await this.sandbox(projectId).listProcesses();
    return procs.map((p) => ({
      id: p.id,
      pid: p.pid,
      state: p.state,
      command: [...p.command],
      cwd: p.cwd ?? "",
    }));
  }
}
