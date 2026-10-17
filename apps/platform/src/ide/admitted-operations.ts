import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import {
  DEFAULT_READ_LINES,
  formatExecutionId,
  formatWorkspaceId,
  MAX_CODE_DIAGNOSTICS,
  MAX_EXECUTION_CURSOR,
  MAX_FILE_BYTES,
  newUuidV7,
  type WorkspaceState as PublicWorkspaceState,
  parseExecutionId,
  VerificationImagePathSchema,
  type WorkspaceEditResult,
  WorkspaceEnsureResultSchema,
  type WorkspaceExecResult,
  WorkspaceExecutionCancelInputSchema,
  WorkspaceExecutionInspectInputSchema,
  type WorkspaceLogsResult,
  type WorkspaceProcessInfo,
  type WorkspaceTextSlice,
} from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import type { DeploymentIntentService } from "../deployments/intent.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import type {
  AuthorizedProject,
  ProjectsService,
} from "../projects/service.js";
import type { CommandInspection } from "../sandbox/native-io.js";
import type { CodeIntelligenceRuntime } from "./code-intelligence.js";
import {
  type CheckpointLedgerCapability,
  type CheckpointSourceCapability,
  DevelopmentCheckpointService,
} from "./development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import { planExactEdit } from "./exact-edit.js";
import type { IOperationDeadline } from "./operation-deadline.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceState,
} from "./runtime.js";
import type { WorkspaceMutationControl } from "./workspace-admission-client.js";

function publicExecution(
  result: CommandInspection,
  projectId: string,
): WorkspaceExecResult {
  return {
    execution_id: formatExecutionId(result.executionId, projectId),
    status: result.status,
    command_status: result.commandStatus,
    activity: result.activity,
    exit_code: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    truncated: result.truncated,
    execution_outcome: result.executionOutcome,
    stdout_cursor: result.stdoutCursor,
    stderr_cursor: result.stderrCursor,
    output_failure: result.outputFailure,
    ...(result.retryAfterMs ||
    result.executionOutcome === "unknown" ||
    result.status === "running" ||
    result.status === "saturated" ||
    result.status === "unavailable"
      ? { retry_after_ms: result.retryAfterMs ?? 1_000 }
      : {}),
  };
}

import { WorkspaceSourceService } from "./workspace-source.js";
import {
  observeWorkspaceState,
  observeWorkspaceStatus,
} from "./workspace-state.js";

export interface WorkspaceMutationAdmission {
  withWorkspaceMutation<T>(
    projectId: string,
    action: (control: WorkspaceMutationControl) => Promise<T>,
    kind?: "exec" | "other",
  ): Promise<T>;
}

export interface CheckpointSnapshotCapability {
  create(
    projectId: string,
    deadline?: IOperationDeadline,
  ): Promise<{ id: string }>;
  verify(
    projectId: string,
    snapshotId: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
}

function requireDatabase(db: Database | null): Database {
  if (!db) throw new Error("scoped_ide_capability_missing");
  return db;
}

/** Workspace algorithms. Production injects short SQL phase capabilities. */
export class AdmittedIdeOperations {
  constructor(
    db: Database | null,
    private readonly projects: Pick<
      ProjectsService,
      "getAuthorizedProject" | "touchAuthorizedActivity"
    >,
    private readonly runtime: WorkspaceRuntime,
    private readonly admission: WorkspaceMutationAdmission,
    private readonly telemetry?: Telemetry,
    private readonly quotaPolicy: Pick<
      QuotaPolicy,
      "workspace" | "observation"
    > = DEFAULT_QUOTA_POLICY,
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "workspace" | "operations"
    > = DEFAULT_RUNTIME_CONFIG,
    private readonly codeIntelligence?: CodeIntelligenceRuntime,
    private readonly checkpointSnapshots?: CheckpointSnapshotCapability,
    private readonly checkpointLedger: CheckpointLedgerCapability = new DevelopmentCheckpointLedger(
      requireDatabase(db),
    ),
    private readonly checkpointSource?: CheckpointSourceCapability,
    private readonly sources: Pick<
      WorkspaceSourceService,
      "template" | "currentCheckpoint"
    > = new WorkspaceSourceService(requireDatabase(db)),
    private readonly deploymentIntents?: Pick<
      DeploymentIntentService,
      "handoff"
    >,
  ) {}

  async outline(principal: Principal, projectPublicId: string, path: string) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    const codeIntelligence = this.codeIntelligence;
    if (!codeIntelligence) {
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("semantic_runtime_missing"),
      });
    }
    return this.semanticRead(projectId, source, (generation) =>
      codeIntelligence.outline(projectId, source, path, generation),
    );
  }

  async diagnostics(
    principal: Principal,
    projectPublicId: string,
    scope: "changed" | "workspace" = "changed",
    limit = MAX_CODE_DIAGNOSTICS,
  ) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    const codeIntelligence = this.codeIntelligence;
    if (!codeIntelligence)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("semantic_runtime_missing"),
      });
    return this.semanticRead(projectId, source, (generation) =>
      codeIntelligence.diagnostics(
        projectId,
        source,
        scope,
        generation,
        Math.min(limit, this.quotaPolicy.observation.maxCodeDiagnostics),
      ),
    );
  }

  async definition(
    principal: Principal,
    projectPublicId: string,
    path: string,
    line: number,
    character: number,
  ) {
    return this.semanticLocations(
      "definition",
      principal,
      projectPublicId,
      path,
      line,
      character,
    );
  }

  async references(
    principal: Principal,
    projectPublicId: string,
    path: string,
    line: number,
    character: number,
  ) {
    return this.semanticLocations(
      "references",
      principal,
      projectPublicId,
      path,
      line,
      character,
    );
  }

  private async semanticLocations(
    kind: "definition" | "references",
    principal: Principal,
    projectPublicId: string,
    path: string,
    line: number,
    character: number,
  ) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    const codeIntelligence = this.codeIntelligence;
    if (!codeIntelligence)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("semantic_runtime_missing"),
      });
    return this.semanticRead(projectId, source, (generation) =>
      codeIntelligence[kind](
        projectId,
        source,
        path,
        line,
        character,
        generation,
      ),
    );
  }

  private async semanticRead<T>(
    projectId: string,
    source: WorkspaceSource,
    query: (generation: number) => Promise<T>,
  ): Promise<T> {
    // Semantic preparation/startup is a mutation and shares the same authority.
    return this.serialized(
      projectId,
      async (control) => {
        const generation = await control.current();
        const result = await query(generation);
        if ((await control.current()) !== generation)
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("source_generation_changed_during_semantic_read"),
          });
        return result;
      },
      source,
    );
  }

  private async authorizedProject(
    principal: Principal,
    projectPublicId: string,
  ): Promise<AuthorizedProject> {
    return this.projects.getAuthorizedProject(principal, projectPublicId);
  }

  private async authorizedWorkspace(
    principal: Principal,
    projectPublicId: string,
  ) {
    const project = await this.authorizedProject(principal, projectPublicId);
    const source = await this.sources.template(project.id);
    return {
      project,
      projectId: project.id,
      projectPublicId: project.publicId,
      workspaceId: project.workspaceId,
      source,
    };
  }

  private serialized<T>(
    projectId: string,
    action: (control: WorkspaceMutationControl) => Promise<T>,
    source: WorkspaceSource,
  ): Promise<T> {
    return this.admission.withWorkspaceMutation(projectId, async (control) => {
      // Resolve mutable source truth only after acquiring the Project control.
      const checkpoint = await this.sources.currentCheckpoint(projectId);
      source.template.bootstrapAllowed = checkpoint === null;
      if (checkpoint) source.checkpoint = checkpoint;
      else delete source.checkpoint;
      return action(control);
    });
  }

  /** Observe without acquiring a control or hydrating compute. */
  async state(
    principal: Principal,
    projectPublicId: string,
  ): Promise<PublicWorkspaceState> {
    const project = await this.authorizedProject(principal, projectPublicId);
    const state = await this.runtime.inspect(project.id);
    return observeWorkspaceStatus(state, project.id);
  }

  async ensure(
    principal: Principal,
    projectPublicId: string,
    startDevelopmentProcess = false,
  ) {
    const { project, projectId, workspaceId, source } =
      await this.authorizedWorkspace(principal, projectPublicId);
    const telemetry = this.telemetry?.child({
      project_id: projectPublicId,
      workspace_id: formatWorkspaceId(workspaceId),
    });
    const action = () =>
      this.serialized(
        projectId,
        async (control) => {
          const state = await this.runtime.ensure(
            projectId,
            source,
            startDevelopmentProcess,
          );
          await control.current();
          return state;
        },
        source,
      );
    let state: WorkspaceState;
    try {
      state = telemetry
        ? await telemetry.span("workspace.ensure", action)
        : await action();
    } catch (error) {
      telemetry?.warn("workspace.failed", {
        error_code:
          error instanceof VibeEasyError ? error.code : "internal.unexpected",
      });
      throw error;
    }
    if (telemetry && state.timings_ms) {
      const phases = {
        container_ready: state.timings_ms.container_ready_ms,
        source_hydrate: state.timings_ms.source_hydrate_ms,
        dependency_install: state.timings_ms.dependency_install_ms,
        dev_server_ready: state.timings_ms.dev_server_ready_ms,
        orchestration: state.timings_ms.orchestration_ms,
      };
      for (const [phase, duration_ms] of Object.entries(phases)) {
        telemetry.info("workspace.startup_phase", {
          provider_operation: phase,
          duration_ms,
          resource_type: state.timings_ms.warm_path ? "warm" : "cold",
        });
      }
    }
    telemetry?.info("workspace.ready", {
      duration_ms: state.timings_ms?.ensure_total_ms,
    });
    await this.projects.touchAuthorizedActivity(principal, project, new Date());
    return WorkspaceEnsureResultSchema.parse(
      observeWorkspaceState(state, project.id),
    );
  }

  async checkpoint(
    principal: Principal,
    projectPublicId: string,
    message?: string,
  ) {
    const { id: projectId, workspaceId } = await this.authorizedProject(
      principal,
      projectPublicId,
    );
    const deploymentIntents = this.deploymentIntents;
    const action = () =>
      new DevelopmentCheckpointService(
        this.runtime,
        this.admission,
        this.checkpointLedger,
        this.sources,
        this.checkpointSnapshots,
        this.checkpointSource,
        this.runtimeConfig,
        deploymentIntents
          ? (id, checkpointId) => deploymentIntents.handoff(id, checkpointId)
          : undefined,
        (error) => this.telemetry?.capture(error),
      ).checkpoint({
        projectId,
        intentId: newUuidV7(),
        reason: "manual",
        userId: principal.userId,
        message,
      });
    const telemetry = this.telemetry?.child({
      project_id: projectPublicId,
      workspace_id: formatWorkspaceId(workspaceId),
    });
    try {
      const result = telemetry
        ? await telemetry.span("workspace.checkpoint", action)
        : await action();
      telemetry?.info("checkpoint.completed");
      return result;
    } catch (error) {
      const mapped =
        error instanceof VibeEasyError &&
        error.code === "execution.outcome_unknown"
          ? new VibeEasyError("workspace.outcome_unknown", { cause: error })
          : error;
      telemetry?.warn("checkpoint.failed", {
        error_code:
          mapped instanceof VibeEasyError ? mapped.code : "internal.unexpected",
      });
      throw mapped;
    }
  }

  /** A timed-out command has an unknown outcome and requires inspection before retry. */
  async exec(
    principal: Principal,
    projectPublicId: string,
    argv: [string, ...string[]],
  ) {
    const { projectId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      async (control) => {
        const started = Date.now();
        // Reserve a generation before the command can mutate source or lose its outcome.
        await control.advance();
        const result = await this.runtime.startExec(
          projectId,
          source,
          argv,
          newUuidV7(),
          {
            deadlineMs:
              started + this.runtimeConfig.operations.defaultOperationTimeoutMs,
            commandTimeoutMs: this.runtimeConfig.workspace.commandTimeoutMs,
            maxOutputBytes: Math.min(
              this.quotaPolicy.workspace.maxOutputBytes,
              MAX_EXECUTION_CURSOR,
            ),
            headroomMs: this.runtimeConfig.operations.minOperationHeadroomMs,
          },
        );
        this.telemetry
          ?.child({
            project_id: projectPublicId,
            workspace_id: formatWorkspaceId(workspaceId),
          })
          .info("workspace.exec", {
            executable: argv[0],
            duration_ms: Date.now() - started,
            exit_code: result.exitCode ?? undefined,
            outcome:
              result.status !== "terminal" ||
              result.executionOutcome === "unknown"
                ? "unknown"
                : result.exitCode === 0
                  ? "succeeded"
                  : "failed",
          });
        return publicExecution(result, projectId);
      },
      source,
    );
  }

  async inspectExecution(
    principal: Principal,
    projectPublicId: string,
    executionId: string,
    stdoutCursor = 0,
    stderrCursor = 0,
    waitMs = 1_000,
    signal?: AbortSignal,
  ): Promise<WorkspaceExecResult> {
    const parsed = WorkspaceExecutionInspectInputSchema.safeParse({
      project_id: projectPublicId,
      execution_id: executionId,
      stdout_cursor: stdoutCursor,
      stderr_cursor: stderrCursor,
      wait_ms: waitMs,
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const project = await this.authorizedProject(principal, projectPublicId);
    try {
      return publicExecution(
        await this.runtime.inspectExecution(
          project.id,
          parseExecutionId(executionId, project.id),
          { stdoutCursor, stderrCursor },
          waitMs,
          signal,
        ),
        project.id,
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Execution belongs to another Project"
      )
        throw new VibeEasyError("project.not_found");
      if (
        error instanceof Error &&
        error.message === "Native execution identity unavailable"
      )
        throw new VibeEasyError("workspace.unavailable", { cause: error });
      throw error;
    }
  }

  async cancelExecution(
    principal: Principal,
    projectPublicId: string,
    executionId: string,
  ): Promise<WorkspaceExecResult> {
    const parsed = WorkspaceExecutionCancelInputSchema.safeParse({
      project_id: projectPublicId,
      execution_id: executionId,
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const project = await this.authorizedProject(principal, projectPublicId);
    let nativeId: string;
    try {
      nativeId = parseExecutionId(executionId, project.id);
    } catch {
      throw new VibeEasyError("project.not_found");
    }
    return publicExecution(
      await this.runtime.cancelExecution(project.id, nativeId),
      project.id,
    );
  }

  /** Passive image observation: no source lookup, hydration or development mark. */
  async readImage(principal: Principal, projectPublicId: string, path: string) {
    const parsed = VerificationImagePathSchema.safeParse(path);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const project = await this.authorizedProject(principal, projectPublicId);
    const result = await this.runtime.readImage(project.id, parsed.data);
    if (result === null) throw new VibeEasyError("workspace.file_not_found");
    return result;
  }

  async readFile(principal: Principal, projectPublicId: string, path: string) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      async () => {
        const bytes = await this.runtime.readFile(projectId, source, path);
        // An acknowledged absence has no outstanding provider continuation.
        if (bytes === null) throw new VibeEasyError("workspace.file_not_found");
        return bytes;
      },
      source,
    );
  }

  async readText(
    principal: Principal,
    projectPublicId: string,
    path: string,
    options?: { start_line?: number; end_line?: number; limit?: number },
  ): Promise<WorkspaceTextSlice> {
    if (options?.start_line !== undefined && options.start_line < 1) {
      throw new VibeEasyError("request.validation_failed", {
        details: { fields: ["start_line"] },
      });
    }
    if (
      options?.start_line !== undefined &&
      options?.end_line !== undefined &&
      options.end_line < options.start_line
    ) {
      throw new VibeEasyError("request.validation_failed", {
        details: { fields: ["end_line"] },
      });
    }

    const bytes = await this.readFile(principal, projectPublicId, path);
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw new VibeEasyError("request.validation_failed");
    }

    let decoded: string;
    try {
      decoded = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: false,
      }).decode(bytes);
    } catch (cause) {
      throw new VibeEasyError("request.validation_failed", { cause });
    }

    if (bytes.byteLength === 0 || decoded === "") {
      return {
        path,
        start_line: 1,
        end_line: 0,
        total_lines: 0,
        truncated: false,
        content: "",
      };
    }

    const lines = decoded.split("\n");
    const totalLines = lines.length;
    const startLine = options?.start_line ?? 1;

    if (startLine > totalLines) {
      return {
        path,
        start_line: startLine,
        end_line: totalLines,
        total_lines: totalLines,
        truncated: false,
        content: "",
      };
    }

    const defaultEnd = Math.min(totalLines, startLine + DEFAULT_READ_LINES - 1);
    const requestedEnd = options?.end_line ?? defaultEnd;
    const maxAllowedEnd = options?.limit
      ? startLine + options.limit - 1
      : startLine + DEFAULT_READ_LINES - 1;
    const effectiveEnd = Math.min(requestedEnd, maxAllowedEnd, totalLines);

    const endLine = Math.max(startLine, effectiveEnd);
    const sliceLines = lines.slice(startLine - 1, endLine);
    const truncated = endLine < totalLines;

    return {
      path,
      start_line: startLine,
      end_line: endLine,
      total_lines: totalLines,
      truncated,
      content: sliceLines.join("\n"),
    };
  }

  async writeFile(
    principal: Principal,
    projectPublicId: string,
    path: string,
    bytes: Uint8Array,
  ) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    await this.serialized(
      projectId,
      async (control) => {
        await control.advance();
        await this.runtime.writeFile(projectId, source, path, bytes);
      },
      source,
    );
  }

  async editFile(
    principal: Principal,
    projectPublicId: string,
    input: {
      path: string;
      old_text: string;
      new_text: string;
      replace_all?: boolean;
    },
  ): Promise<WorkspaceEditResult> {
    if (!input.old_text.isWellFormed() || !input.new_text.isWellFormed()) {
      throw new VibeEasyError("request.validation_failed", {
        details: {
          fields: [!input.old_text.isWellFormed() ? "old_text" : "new_text"],
        },
      });
    }

    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      async (control) => {
        const bytes = await this.runtime.readFile(
          projectId,
          source,
          input.path,
        );
        if (bytes === null) throw new VibeEasyError("workspace.file_not_found");
        if (bytes.byteLength > MAX_FILE_BYTES) {
          throw new VibeEasyError("request.validation_failed");
        }

        const hasBom =
          bytes.byteLength >= 3 &&
          bytes[0] === 0xef &&
          bytes[1] === 0xbb &&
          bytes[2] === 0xbf;
        const contentBytes = hasBom ? bytes.subarray(3) : bytes;

        let decoded: string;
        try {
          decoded = new TextDecoder("utf-8", {
            fatal: true,
            ignoreBOM: false,
          }).decode(contentBytes);
        } catch (cause) {
          throw new VibeEasyError("request.validation_failed", { cause });
        }

        const plan = planExactEdit(
          decoded,
          input.old_text,
          input.new_text,
          input.replace_all ?? false,
        );

        switch (plan.kind) {
          case "not_found":
            throw new VibeEasyError("edit.context_not_found", {
              details: { path: input.path },
            });
          case "ambiguous":
            throw new VibeEasyError("edit.context_ambiguous", {
              details: { path: input.path, match_count: plan.matchCount },
            });
          case "unchanged":
            return {
              path: input.path,
              replacements: 0,
              changed: false,
            };
          case "replace": {
            const encoded = new TextEncoder().encode(plan.content);
            const totalBytes = (hasBom ? 3 : 0) + encoded.byteLength;
            if (totalBytes > MAX_FILE_BYTES) {
              throw new VibeEasyError("request.validation_failed", {
                details: { fields: ["new_text"] },
              });
            }

            let finalBytes: Uint8Array;
            if (hasBom) {
              finalBytes = new Uint8Array(3 + encoded.byteLength);
              finalBytes[0] = 0xef;
              finalBytes[1] = 0xbb;
              finalBytes[2] = 0xbf;
              finalBytes.set(encoded, 3);
            } else {
              finalBytes = encoded;
            }

            await control.advance();
            await this.runtime.writeFile(
              projectId,
              source,
              input.path,
              finalBytes,
            );

            return {
              path: input.path,
              replacements: plan.replacements,
              changed: true,
            };
          }
        }
      },
      source,
    );
  }

  async listFiles(
    principal: Principal,
    projectPublicId: string,
    path?: string,
  ) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      () => this.runtime.listFiles(projectId, source, path),
      source,
    );
  }

  async logs(
    principal: Principal,
    projectPublicId: string,
  ): Promise<WorkspaceLogsResult> {
    const project = await this.authorizedProject(principal, projectPublicId);
    const raw = await this.runtime.logs(
      project.id,
      this.quotaPolicy.workspace.maxOutputBytes,
    );
    return {
      stdout: raw.stdout,
      stderr: raw.stderr,
      truncated: raw.truncated,
      status: raw.status,
    };
  }

  async processes(
    principal: Principal,
    projectPublicId: string,
  ): Promise<{
    processes: WorkspaceProcessInfo[];
    last_execution?: PublicWorkspaceState["last_execution"];
  }> {
    const project = await this.authorizedProject(principal, projectPublicId);
    const [raw, state] = await Promise.all([
      this.runtime.processes(project.id),
      this.runtime.inspect(project.id),
    ]);
    return {
      processes: raw.map((p) => ({
        state: p.state,
        command: Array.isArray(p.command) ? p.command : [p.command],
        cwd: p.cwd ?? "/workspace/project",
      })),
      ...(state.last_execution
        ? {
            last_execution: {
              ...state.last_execution,
              execution_id: formatExecutionId(
                state.last_execution.execution_id,
                project.id,
              ),
            },
          }
        : {}),
    };
  }
}
