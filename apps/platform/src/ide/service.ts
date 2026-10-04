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
  type WorkspaceEditResult,
  type WorkspaceLogsResult,
  type WorkspaceProcessInfo,
  type WorkspaceTextSlice,
} from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import type { DevelopmentSourceBackupService } from "../development-source-backups/service.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import type {
  AuthorizedProject,
  ProjectsService,
} from "../projects/service.js";
import { templateSource } from "../projects/templates/registry.js";
import type { CodeIntelligenceRuntime } from "./code-intelligence.js";
import type { SourceGenerationLease } from "./coordinator-client.js";
import { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import { planExactEdit } from "./exact-edit.js";
import {
  type IOperationDeadline,
  OperationDeadline,
} from "./operation-deadline.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceSourceRuntime,
  WorkspaceState,
} from "./runtime.js";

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

/** Authoritative application service for development workspace operations. */
export class HeadlessIdeService {
  constructor(
    private readonly db: Database,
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
    private readonly checkpointLedger: Pick<
      DevelopmentCheckpointLedger,
      "stage" | "finalize" | "inspectStaged" | "inspectFinalized"
    > = new DevelopmentCheckpointLedger(db),
    private readonly checkpointSource?: {
      runtime: WorkspaceSourceRuntime;
      backups: Pick<
        DevelopmentSourceBackupService,
        "register" | "get" | "verify"
      >;
    },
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
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        branch: schema.repositories.developmentBranch,
        providerRepositoryNumber: schema.repositories.providerRepositoryNumber,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.projectId, project.id))
      .limit(1);
    if (!repository) {
      const [selected] = await this.db
        .select({
          versionId: schema.projectTemplateVersions.id,
          sourceRef: schema.projectTemplateVersions.sourceRef,
        })
        .from(schema.projects)
        .innerJoin(
          schema.projectTemplateVersions,
          eq(
            schema.projects.templateVersionId,
            schema.projectTemplateVersions.id,
          ),
        )
        .where(eq(schema.projects.id, project.id))
        .limit(1);
      if (!selected?.sourceRef) throw new VibeEasyError("project.provisioning");
      templateSource(selected.versionId, selected.sourceRef);
      const source: WorkspaceSource = {
        branch: "vibeeasy/dev",
        template: {
          versionId: selected.versionId,
          sourceRef: selected.sourceRef,
          bootstrapAllowed: false, // Resolve mutable checkpoint truth after lease acquisition.
        },
      };
      return {
        projectId: project.id,
        projectPublicId: project.publicId,
        workspaceId: project.workspaceId,
        source,
      };
    }
    if (
      !repository?.providerRepositoryNumber ||
      !Number.isSafeInteger(repository.providerRepositoryNumber) ||
      repository.providerRepositoryNumber <= 0
    )
      throw new VibeEasyError("project.provisioning");
    const source: WorkspaceSource = {
      repository_full_name: repository.fullName,
      branch: repository.branch,
      repository_id: repository.providerRepositoryNumber,
    };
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
      if (source.template) {
        // Authorization/template selection is immutable and may precede queueing.
        // Checkpoint truth is mutable: an earlier lease may have saved source
        // while this caller waited. Never bootstrap from that stale absence.
        const [project] = await this.db
          .select({
            checkpointId: schema.projects.currentDevelopmentCheckpointId,
          })
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .limit(1);
        if (!project) throw new VibeEasyError("project.not_found");
        source.template.bootstrapAllowed = project.checkpointId === null;
      }
      return action(lease);
    });
  }

  /** Observe without acquiring a lease or hydrating compute. */
  async state(principal: Principal, projectPublicId: string) {
    const project = await this.authorizedProject(principal, projectPublicId);
    const state = await this.runtime.inspect(project.id);
    return {
      workspace: {
        status: state.status,
      },
    };
  }

  async ensure(principal: Principal, projectPublicId: string) {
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
          const state = await this.runtime.ensure(projectId, source);
          await lease.current();
          const previewUrl =
            await this.previewIssuer.issuePreviewUrl(projectId);
          return { state, previewUrl };
        },
        source,
      );
    let state: WorkspaceState;
    let previewUrl: string;
    try {
      ({ state, previewUrl } = telemetry
        ? await telemetry.span("workspace.ensure", action)
        : await action());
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
        git_policy: state.timings_ms.git_policy_ms,
        git_hydrate: state.timings_ms.git_hydrate_ms,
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
    return {
      workspace: {
        status: state.status,
      },
      preview_url: previewUrl,
    };
  }

  async checkpoint(
    principal: Principal,
    projectPublicId: string,
    message?: string,
  ) {
    const { projectId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    const deadline = new OperationDeadline(
      this.runtimeConfig.operations.checkpointTimeoutMs,
      Date.now(),
      this.runtimeConfig.operations,
    );
    const action = () =>
      this.serialized(
        projectId,
        async (lease) => {
          deadline.ensureHeadroom();
          if (!this.checkpointSnapshots || !this.checkpointSource)
            throw new VibeEasyError("workspace.unavailable", {
              cause: new Error("checkpoint_snapshot_capability_missing"),
            });
          const checkpointSnapshots = this.checkpointSnapshots;
          const checkpointSource = this.checkpointSource;
          await lease.advance();
          const prepared = await this.runtime.prepareLocalCheckpoint(
            projectId,
            source,
            message,
            deadline,
          );
          let failure: unknown;
          let result: { commit_sha: string; branch: string } | undefined;
          let finalized = false;
          try {
            deadline.ensureHeadroom();
            const operationId = newUuidV7();
            let captureFailure: unknown;
            type Capture =
              | {
                  status: "ready";
                  record: import("../development-source-backups/record.js").SourceBackupRecord;
                  commit_sha: string;
                }
              | { status: "failed" };
            const captured = await lease.effect<Capture>(
              "durable",
              async () => {
                try {
                  return {
                    status: "ready",
                    ...(await checkpointSource.runtime.captureSource(
                      projectId,
                      operationId,
                      message,
                      deadline,
                    )),
                  };
                } catch (cause) {
                  captureFailure = cause;
                  throw cause instanceof VibeEasyError
                    ? cause
                    : new VibeEasyError("workspace.outcome_unknown", { cause });
                }
              },
              async () => {
                const receipt =
                  await checkpointSource.runtime.inspectSourceCapture(
                    projectId,
                    operationId,
                  );
                if (receipt?.status === "ready") return { value: receipt };
                if (receipt?.status === "failed")
                  return { value: { status: "failed" } };
                return null;
              },
            );
            if (captured.status === "failed")
              throw new VibeEasyError("workspace.unavailable", {
                cause: captureFailure ?? new Error("checkpoint_capture_failed"),
              });
            if (captured.commit_sha !== prepared.commitSha)
              throw new VibeEasyError("workspace.unavailable", {
                cause: new Error("checkpoint_source_changed"),
              });
            deadline.ensureHeadroom();
            const backup = await lease.effect(
              "durable",
              async () => {
                try {
                  return await checkpointSource.backups.register(
                    projectId,
                    operationId,
                    captured.commit_sha,
                    captured.record,
                  );
                } catch (cause) {
                  throw new VibeEasyError("workspace.outcome_unknown", {
                    cause,
                  });
                }
              },
              async () => {
                const row = await checkpointSource.backups.get(
                  projectId,
                  operationId,
                );
                return row &&
                  row.gitCommitSha === captured.commit_sha &&
                  row.providerBackupId === captured.record.id &&
                  row.sha256 === captured.record.sha256 &&
                  row.sizeBytes === captured.record.size
                  ? { value: row }
                  : null;
              },
            );
            await checkpointSource.backups.verify(
              projectId,
              backup.id,
              prepared.commitSha,
              deadline,
            );
            const snapshot = await lease.effect("durable", () =>
              checkpointSnapshots.create(projectId, deadline),
            );
            deadline.ensureHeadroom();
            await this.checkpointSnapshots.verify(
              projectId,
              snapshot.id,
              deadline,
            );
            deadline.ensureHeadroom();
            const staged = await lease.effect(
              "durable",
              () =>
                this.checkpointLedger.stage(projectId, backup.id, snapshot.id),
              () =>
                this.checkpointLedger.inspectStaged(
                  projectId,
                  backup.id,
                  snapshot.id,
                ),
            );
            await checkpointSource.backups.verify(
              projectId,
              backup.id,
              prepared.commitSha,
              deadline,
            );
            await checkpointSource.runtime.verifySource(
              projectId,
              prepared.commitSha,
              deadline,
            );
            deadline.ensureHeadroom();
            await this.checkpointSnapshots.verify(
              projectId,
              snapshot.id,
              deadline,
            );
            try {
              deadline.ensureHeadroom();
              await lease.effect(
                "durable",
                () => this.checkpointLedger.finalize(projectId, staged.id),
                () =>
                  this.checkpointLedger.inspectFinalized(projectId, staged.id),
              );
              finalized = true;
              result = {
                commit_sha: prepared.commitSha,
                branch: source.branch,
              };
            } catch (error) {
              throw error instanceof VibeEasyError
                ? error
                : new VibeEasyError("workspace.outcome_unknown", {
                    cause: error,
                  });
            }
          } catch (error) {
            failure = error;
          }
          // Unknown preparation/capture/export may still own runtime work.
          if (
            failure instanceof VibeEasyError &&
            (failure.code === "workspace.outcome_unknown" ||
              failure.code === "execution.outcome_unknown")
          )
            throw failure;
          try {
            await this.runtime.resumeAfterCheckpoint(
              projectId,
              prepared.wasRunning,
              deadline,
            );
          } catch (error) {
            if (!failure)
              failure = new VibeEasyError(
                finalized
                  ? "workspace.checkpoint_runtime_unavailable"
                  : "workspace.unavailable",
                { cause: error },
              );
          }
          if (failure) throw failure;
          if (!result)
            throw new VibeEasyError("workspace.outcome_unknown", {
              cause: new Error("checkpoint_result_missing"),
            });
          return result;
        },
        source,
      );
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

  async readFile(principal: Principal, projectPublicId: string, path: string) {
    const { projectId, source } = await this.authorizedWorkspace(
      principal,
      projectPublicId,
    );
    return this.serialized(
      projectId,
      () => this.runtime.readFile(projectId, source, path),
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
