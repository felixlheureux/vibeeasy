import { type Database, schema } from "@vibeeasy/db";
import {
  DEFAULT_READ_LINES,
  formatWorkspaceId,
  MAX_FILE_BYTES,
  type WorkspaceEditResult,
  type WorkspaceLogsResult,
  type WorkspaceProcessInfo,
  type WorkspaceTextSlice,
} from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import type { AppsService, AuthorizedApp } from "../apps/service.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import { planExactEdit } from "./exact-edit.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceState,
} from "./runtime.js";

export interface WorkspaceCoordinator {
  withAppLease<T>(appId: string, action: () => Promise<T>): Promise<T>;
}

export interface PreviewUrlIssuer {
  issuePreviewUrl(appId: string): Promise<string>;
}

/** Authoritative application service for development workspace operations. */
export class HeadlessIdeService {
  constructor(
    private readonly db: Database,
    private readonly apps: AppsService,
    private readonly runtime: WorkspaceRuntime,
    private readonly coordinator: WorkspaceCoordinator,
    private readonly previewIssuer: PreviewUrlIssuer,
    private readonly telemetry?: Telemetry,
  ) {}

  private async authorizedApp(
    principal: Principal,
    appPublicId: string,
  ): Promise<AuthorizedApp> {
    return this.apps.getAuthorizedApp(principal, appPublicId);
  }

  private async authorizedWorkspace(principal: Principal, appPublicId: string) {
    const app = await this.authorizedApp(principal, appPublicId);
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        branch: schema.repositories.developmentBranch,
        providerRepositoryNumber: schema.repositories.providerRepositoryNumber,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, app.id))
      .limit(1);
    if (
      !repository?.providerRepositoryNumber ||
      !Number.isSafeInteger(repository.providerRepositoryNumber) ||
      repository.providerRepositoryNumber <= 0
    )
      throw new VibeEasyError("app.provisioning");
    const source: WorkspaceSource = {
      repository_full_name: repository.fullName,
      branch: repository.branch,
      repository_id: repository.providerRepositoryNumber,
    };
    return {
      appId: app.id,
      appPublicId: app.publicId,
      workspaceId: app.workspaceId,
      source,
    };
  }

  private serialized<T>(appId: string, action: () => Promise<T>): Promise<T> {
    return this.coordinator.withAppLease(appId, action);
  }

  /** Observe without acquiring a lease or hydrating compute. */
  async state(principal: Principal, appPublicId: string) {
    const app = await this.authorizedApp(principal, appPublicId);
    const state = await this.runtime.inspect(app.id);
    return {
      workspace: {
        workspace_id: formatWorkspaceId(app.workspaceId),
        status: state.status,
      },
    };
  }

  async ensure(principal: Principal, appPublicId: string) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    const telemetry = this.telemetry?.child({
      app_id: appPublicId,
      workspace_id: formatWorkspaceId(workspaceId),
    });
    const action = () =>
      this.serialized(appId, () => this.runtime.ensure(appId, source));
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
    const previewUrl = await this.previewIssuer.issuePreviewUrl(appId);
    return {
      workspace: {
        workspace_id: formatWorkspaceId(workspaceId),
        status: state.status,
      },
      preview_url: previewUrl,
    };
  }

  async checkpoint(
    principal: Principal,
    appPublicId: string,
    message?: string,
  ) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    const action = () =>
      this.serialized(appId, () =>
        this.runtime.checkpoint(appId, source, message),
      );
    const telemetry = this.telemetry?.child({
      app_id: appPublicId,
      workspace_id: formatWorkspaceId(workspaceId),
    });
    try {
      const result = telemetry
        ? await telemetry.span("workspace.checkpoint", action)
        : await action();
      telemetry?.info("checkpoint.completed");
      return result;
    } catch (error) {
      telemetry?.warn("checkpoint.failed", {
        error_code:
          error instanceof VibeEasyError ? error.code : "internal.unexpected",
      });
      throw error;
    }
  }

  /** A timed-out command has an unknown outcome and requires inspection before retry. */
  async exec(
    principal: Principal,
    appPublicId: string,
    argv: [string, ...string[]],
  ) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    return this.serialized(appId, async () => {
      const started = Date.now();
      const result = await this.runtime.exec(appId, source, argv);
      this.telemetry
        ?.child({
          app_id: appPublicId,
          workspace_id: formatWorkspaceId(workspaceId),
        })
        .info("workspace.exec", {
          executable: argv[0],
          duration_ms: Date.now() - started,
          exit_code: result.exit_code,
          outcome: result.timed_out
            ? "unknown"
            : result.exit_code === 0
              ? "succeeded"
              : "failed",
        });
      return {
        ...result,
        execution_outcome: result.timed_out
          ? ("unknown" as const)
          : ("completed" as const),
      };
    });
  }

  async readFile(principal: Principal, appPublicId: string, path: string) {
    const { appId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    return this.serialized(appId, () =>
      this.runtime.readFile(appId, source, path),
    );
  }

  async readText(
    principal: Principal,
    appPublicId: string,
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

    const bytes = await this.readFile(principal, appPublicId, path);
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
    appPublicId: string,
    path: string,
    bytes: Uint8Array,
  ) {
    const { appId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    await this.serialized(appId, () =>
      this.runtime.writeFile(appId, source, path, bytes),
    );
  }

  async editFile(
    principal: Principal,
    appPublicId: string,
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

    const { appId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    return this.serialized(appId, async () => {
      const bytes = await this.runtime.readFile(appId, source, input.path);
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

          await this.runtime.writeFile(appId, source, input.path, finalBytes);

          return {
            path: input.path,
            replacements: plan.replacements,
            changed: true,
          };
        }
      }
    });
  }

  async listFiles(principal: Principal, appPublicId: string, path?: string) {
    const { appId, source } = await this.authorizedWorkspace(
      principal,
      appPublicId,
    );
    return this.serialized(appId, () =>
      this.runtime.listFiles(appId, source, path),
    );
  }

  async logs(
    principal: Principal,
    appPublicId: string,
  ): Promise<WorkspaceLogsResult> {
    const app = await this.authorizedApp(principal, appPublicId);
    const raw = await this.runtime.logs(app.id);
    return {
      stdout: raw.stdout,
      stderr: raw.stderr,
      truncated: raw.truncated,
      status: raw.status,
    };
  }

  async processes(
    principal: Principal,
    appPublicId: string,
  ): Promise<WorkspaceProcessInfo[]> {
    const app = await this.authorizedApp(principal, appPublicId);
    const raw = await this.runtime.processes(app.id);
    return raw.map((p) => ({
      state: p.state,
      command: Array.isArray(p.command) ? p.command : [p.command],
      cwd: p.cwd ?? "/workspace/app",
    }));
  }
}
