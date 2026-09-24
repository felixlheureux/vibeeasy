import { type Database, schema } from "@vibeeasy/db";
import {
  DEFAULT_READ_LINES,
  MAX_FILE_BYTES,
  parseId,
  type WorkspaceTextSlice,
} from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import type { Actor, AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import { withAppLease } from "./coordinator-client.js";
import { createWorkspaceToken } from "./preview-token.js";
import type {
  WorkspaceRuntime,
  WorkspaceSource,
  WorkspaceState,
} from "./runtime.js";

/** Authoritative application service for development workspace operations. */
export class HeadlessIdeService {
  constructor(
    private readonly db: Database,
    private readonly apps: AppsService,
    private readonly env: Env,
    private readonly runtime: WorkspaceRuntime,
    private readonly telemetry?: Telemetry,
  ) {}

  private async authorizedApp(actor: Actor, appPublicId: string) {
    const app = await this.apps.get(actor, appPublicId);
    return {
      appId: parseId("app", appPublicId),
      workspaceId: app.workspace_id,
    };
  }

  private async authorizedWorkspace(actor: Actor, appPublicId: string) {
    const { appId, workspaceId } = await this.authorizedApp(actor, appPublicId);
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        branch: schema.repositories.developmentBranch,
        providerRepositoryNumber: schema.repositories.providerRepositoryNumber,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, appId))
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
    return { appId, workspaceId, source };
  }

  private serialized<T>(appId: string, action: () => Promise<T>): Promise<T> {
    return withAppLease(this.env.APP_COORDINATOR, appId, action);
  }

  /** Observe without acquiring a lease or hydrating compute. */
  async state(actor: Actor, appPublicId: string) {
    const { appId, workspaceId } = await this.authorizedApp(actor, appPublicId);
    const state = await this.runtime.inspect(appId);
    return { workspace: { workspace_id: workspaceId, status: state.status } };
  }

  async ensure(actor: Actor, appPublicId: string) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    const telemetry = this.telemetry?.child({
      app_id: appPublicId,
      workspace_id: workspaceId,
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
    if (!this.env.SANDBOX_ACCESS_SECRET)
      throw new Error("SANDBOX_ACCESS_SECRET is not configured");
    if (!this.env.SANDBOX_HOSTNAME)
      throw new Error("SANDBOX_HOSTNAME is not configured");
    const token = await createWorkspaceToken(
      appId,
      this.env.SANDBOX_ACCESS_SECRET,
    );
    return {
      workspace: { workspace_id: workspaceId, status: state.status },
      preview_url: `https://${this.env.SANDBOX_HOSTNAME}/s/${token}/`,
    };
  }

  async checkpoint(actor: Actor, appPublicId: string, message?: string) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    const action = () =>
      this.serialized(appId, () =>
        this.runtime.checkpoint(appId, source, message),
      );
    const telemetry = this.telemetry?.child({
      app_id: appPublicId,
      workspace_id: workspaceId,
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
  async exec(actor: Actor, appPublicId: string, argv: [string, ...string[]]) {
    const { appId, workspaceId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    return this.serialized(appId, async () => {
      const started = Date.now();
      const result = await this.runtime.exec(appId, source, argv);
      this.telemetry
        ?.child({ app_id: appPublicId, workspace_id: workspaceId })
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

  async readFile(actor: Actor, appPublicId: string, path: string) {
    const { appId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    return this.serialized(appId, () =>
      this.runtime.readFile(appId, source, path),
    );
  }

  async readText(
    actor: Actor,
    appPublicId: string,
    path: string,
    options?: { start_line?: number; end_line?: number; limit?: number },
  ): Promise<WorkspaceTextSlice> {
    const startLine = options?.start_line ?? 1;
    if (startLine < 1) throw new VibeEasyError("request.validation_failed");
    if (options?.end_line !== undefined && options.end_line < startLine) {
      throw new VibeEasyError("request.validation_failed");
    }

    const bytes = await this.readFile(actor, appPublicId, path);
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw new VibeEasyError("request.validation_failed");
    }

    let decoded: string;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new VibeEasyError("request.validation_failed");
    }

    const lines = decoded.length === 0 ? [] : decoded.split("\n");
    const totalLines = lines.length;

    if (totalLines === 0) {
      return {
        path,
        start_line: startLine,
        end_line: 0,
        total_lines: 0,
        truncated: false,
        content: "",
      };
    }

    const limit = options?.limit ?? DEFAULT_READ_LINES;
    const maxAllowedEnd = startLine + limit - 1;
    const requestedEnd = options?.end_line ?? maxAllowedEnd;
    const targetEnd = Math.min(requestedEnd, maxAllowedEnd);
    const endLine = Math.min(totalLines, targetEnd);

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
    actor: Actor,
    appPublicId: string,
    path: string,
    bytes: Uint8Array,
  ) {
    const { appId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    await this.serialized(appId, () =>
      this.runtime.writeFile(appId, source, path, bytes),
    );
  }

  async listFiles(actor: Actor, appPublicId: string, path?: string) {
    const { appId, source } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    return this.serialized(appId, () =>
      this.runtime.listFiles(appId, source, path),
    );
  }

  async logs(actor: Actor, appPublicId: string) {
    const { appId } = await this.authorizedApp(actor, appPublicId);
    return this.runtime.logs(appId);
  }

  async processes(actor: Actor, appPublicId: string) {
    const { appId } = await this.authorizedApp(actor, appPublicId);
    return this.runtime.processes(appId);
  }
}
