import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import {
  DEFAULT_READ_LINES,
  formatWorkspaceId,
  MAX_CODE_DIAGNOSTICS,
  MAX_FILE_BYTES,
  newUuidV7,
  type WorkspaceState as PublicWorkspaceState,
  VerificationImagePathSchema,
  type WorkspaceEditResult,
  WorkspaceEnsureResultSchema,
  type WorkspaceLogsResult,
  WorkspacePreviewStartResultSchema,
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
import type { CodeIntelligenceRuntime } from "./code-intelligence.js";
import type { SourceGenerationLease } from "./coordinator-client.js";
import {
  type CheckpointLedgerCapability,
  type CheckpointSourceCapability,
  DevelopmentCheckpointService,
} from "./development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import { planExactEdit } from "./exact-edit.js";
import type { IOperationDeadline } from "./operation-deadline.js";
import {
  observeDevelopmentReadiness,
  type PreviewReadinessObserver,
} from "./preview-readiness.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceState,
} from "./runtime.js";
import { WorkspaceSourceService } from "./workspace-source.js";

export interface WorkspaceCoordinator {
  withProjectLease<T>(
    projectId: string,
    action: (lease: SourceGenerationLease) => Promise<T>,
  ): Promise<T>;
}

export interface PreviewUrlIssuer {
  issuePreviewUrl(projectId: string): Promise<string>;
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

/** DB-scoped workspace algorithms. Production composition creates these only after admission. */
export class AdmittedIdeOperations {
  constructor(
    db: Database,
    private readonly projects: ProjectsService,
    private readonly runtime: WorkspaceRuntime,
    private readonly coordinator: WorkspaceCoordinator,
    private readonly previewIssuer: PreviewUrlIssuer,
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
      db,
    ),
    private readonly checkpointSource?: CheckpointSourceCapability,
    private readonly sources: Pick<
      WorkspaceSourceService,
      "template" | "currentCheckpoint"
    > = new WorkspaceSourceService(db),
    private readonly deploymentIntents?: Pick<
      DeploymentIntentService,
      "handoff"
    >,
    private readonly previewReadiness?: PreviewReadinessObserver,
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
      async (lease) => {
        const generation = await lease.current();
        const result = await query(generation);
        if ((await lease.current()) !== generation)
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
    return this.projects.getAuthorizedActiveProject(principal, projectPublicId);
  }

  private async authorizedWorkspace(
    principal: Principal,
    projectPublicId: string,
  ) {
    const project = await this.authorizedProject(principal, projectPublicId);
    const source = await this.sources.template(project.id);
    return {
      projectId: project.id,
      projectPublicId: project.publicId,
      workspaceId: project.workspaceId,
      source,
    };
  }

  private serialized<T>(
    projectId: string,
    action: (lease: SourceGenerationLease) => Promise<T>,
    source: WorkspaceSource,
  ): Promise<T> {
    return this.coordinator.withProjectLease(projectId, async (lease) => {
      // Resolve mutable source truth only after acquiring the Project lease.
      const checkpoint = await this.sources.currentCheckpoint(projectId);
      source.template.bootstrapAllowed = checkpoint === null;
      if (checkpoint) source.checkpoint = checkpoint;
      else delete source.checkpoint;
      return action(lease);
    });
  }

  /** Observe without acquiring a lease or hydrating compute. */
  async state(
    principal: Principal,
    projectPublicId: string,
  ): Promise<PublicWorkspaceState> {
    const project = await this.authorizedProject(principal, projectPublicId);
    const state = await this.runtime.inspect(project.id);
    return observeDevelopmentReadiness(state, async () => {
      const url = await this.previewIssuer.issuePreviewUrl(project.id);
      return this.previewReadiness?.observe(url);
    });
  }

  /** Navigation only: never hydrate source, acquire a mutation lease, or start compute. */
  async previewUrl(principal: Principal, projectPublicId: string) {
    const project = await this.authorizedProject(principal, projectPublicId);
    const state = await this.runtime.inspect(project.id);
    if (state.status !== "ready" || !state.dev_process_id)
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("preview_workspace_not_ready"),
      });
    return {
      preview_url: await this.previewIssuer.issuePreviewUrl(project.id),
    };
  }

  /** Human startup: lease-admitted, active-only, with no source preparation fallback. */
  async previewStart(principal: Principal, projectPublicId: string) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      async (lease) => {
        await lease.current();
        const state = await this.runtime.startActiveDevelopmentProcess(
          projectId,
          source,
        );
        let previewUrl: string | undefined;
        const readiness = await observeDevelopmentReadiness(state, async () => {
          previewUrl = await this.previewIssuer.issuePreviewUrl(projectId);
          return this.previewReadiness?.observe(previewUrl);
        });
        await lease.current();
        if (readiness.preview?.status !== "available" || !previewUrl) {
          throw new VibeEasyError(
            readiness.preview?.status === "unknown"
              ? "workspace.outcome_unknown"
              : "workspace.unavailable",
            { cause: new Error("preview_start_readiness_unconfirmed") },
          );
        }
        const result = WorkspacePreviewStartResultSchema.parse({
          preview_url: previewUrl,
        });
        await this.projects.touchActivity(projectId, new Date());
        return result;
      },
      source,
    );
  }

  async ensure(
    principal: Principal,
    projectPublicId: string,
    startDevelopmentProcess = false,
  ) {
    const { projectId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    const telemetry = this.telemetry?.child({
      project_id: projectPublicId,
      workspace_id: formatWorkspaceId(workspaceId),
    });
    const action = () =>
      this.serialized(
        projectId,
        async (lease) => {
          const state = await this.runtime.ensure(
            projectId,
            source,
            startDevelopmentProcess,
          );
          await lease.current();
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
    await this.projects.touchActivity(projectId, new Date());
    return WorkspaceEnsureResultSchema.parse(
      await observeDevelopmentReadiness(state, () => undefined),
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
        this.coordinator,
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
      async (lease) => {
        const started = Date.now();
        // Reserve a generation before the command can mutate source or lose its outcome.
        await lease.advance();
        const result = await this.runtime.exec(projectId, source, argv, {
          deadlineMs:
            started + this.runtimeConfig.operations.defaultOperationTimeoutMs,
          commandTimeoutMs: this.runtimeConfig.workspace.commandTimeoutMs,
          maxOutputBytes: this.quotaPolicy.workspace.maxOutputBytes,
          headroomMs: this.runtimeConfig.operations.minOperationHeadroomMs,
        });
        this.telemetry
          ?.child({
            project_id: projectPublicId,
            workspace_id: formatWorkspaceId(workspaceId),
          })
          .info("workspace.exec", {
            executable: argv[0],
            duration_ms: Date.now() - started,
            exit_code: result.exit_code,
            outcome:
              result.timed_out || result.execution_outcome === "unknown"
                ? "unknown"
                : result.exit_code === 0
                  ? "succeeded"
                  : "failed",
          });
        return {
          ...result,
          execution_outcome:
            result.timed_out || result.execution_outcome === "unknown"
              ? ("unknown" as const)
              : result.execution_outcome,
        };
      },
      source,
    );
  }

  /** Lease-admitted observation: no source lookup, hydration or development mark. */
  async readImage(principal: Principal, projectPublicId: string, path: string) {
    const parsed = VerificationImagePathSchema.safeParse(path);
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const project = await this.authorizedProject(principal, projectPublicId);
    return this.coordinator.withProjectLease(project.id, async (lease) => {
      const result = await this.runtime.readImage(project.id, parsed.data);
      if (result === null)
        return lease.rejectSettled(
          new VibeEasyError("workspace.file_not_found"),
        );
      return result;
    });
  }

  async readFile(principal: Principal, projectPublicId: string, path: string) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      async (lease) => {
        const bytes = await this.runtime.readFile(projectId, source, path);
        // An acknowledged absence has no outstanding provider continuation.
        if (bytes === null)
          return lease.rejectSettled(
            new VibeEasyError("workspace.file_not_found"),
          );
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
      async (lease) => {
        await lease.advance();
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
      async (lease) => {
        const bytes = await this.runtime.readFile(
          projectId,
          source,
          input.path,
        );
        if (bytes === null)
          return lease.rejectSettled(
            new VibeEasyError("workspace.file_not_found"),
          );
        if (bytes.byteLength > MAX_FILE_BYTES) {
          return lease.rejectSettled(
            new VibeEasyError("request.validation_failed"),
          );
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
          return lease.rejectSettled(
            new VibeEasyError("request.validation_failed", { cause }),
          );
        }

        const plan = planExactEdit(
          decoded,
          input.old_text,
          input.new_text,
          input.replace_all ?? false,
        );

        switch (plan.kind) {
          case "not_found":
            return lease.rejectSettled(
              new VibeEasyError("edit.context_not_found", {
                details: { path: input.path },
              }),
            );
          case "ambiguous":
            return lease.rejectSettled(
              new VibeEasyError("edit.context_ambiguous", {
                details: { path: input.path, match_count: plan.matchCount },
              }),
            );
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
              return lease.rejectSettled(
                new VibeEasyError("request.validation_failed", {
                  details: { fields: ["new_text"] },
                }),
              );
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

            await lease.advance();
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
  ): Promise<WorkspaceProcessInfo[]> {
    const project = await this.authorizedProject(principal, projectPublicId);
    const raw = await this.runtime.processes(project.id);
    return raw.map((p) => ({
      state: p.state,
      command: Array.isArray(p.command) ? p.command : [p.command],
      cwd: p.cwd ?? "/workspace/project",
    }));
  }
}
