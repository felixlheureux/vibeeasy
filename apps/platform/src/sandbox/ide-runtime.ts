import type { Env } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type { WorkspaceRuntime, WorkspaceSource } from "../ide/runtime.js";
import { EXEC_DEFAULT_CAP_MS, OperationDeadline } from "./deadlines.js";
import { classifySandboxFailure, retryPreparation } from "./errors.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import { getDevServerLogs, runCommand } from "./processes.js";
import { getSandboxInstance, type SandboxInstance } from "./runtime.js";
import { WorkspaceManager } from "./workspace.js";

/** Cloudflare implementation of the IDE-owned workspace capabilities. */
export class CloudflareWorkspaceRuntime implements WorkspaceRuntime {
  constructor(
    private readonly env: Env,
    private readonly sandboxForApp: (
      env: Env,
      appId: string,
    ) => SandboxInstance = getSandboxInstance,
    private readonly workspace: Pick<
      WorkspaceManager,
      "inspect" | "ensure" | "checkpoint" | "prepare"
    > = new WorkspaceManager(),
  ) {}

  private sandbox(appId: string) {
    return this.sandboxForApp(this.env, appId);
  }

  inspect(appId: string) {
    return this.workspace.inspect(this.sandbox(appId));
  }

  async ensure(appId: string, source: WorkspaceSource) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    try {
      return await retryPreparation(() =>
        this.workspace.ensure(sandbox, source, { deadline }),
      );
    } catch (error) {
      throw enrichError(error, {
        provider: "cloudflare",
        provider_operation: "sandbox.ensure",
        phase: "workspace_ensure",
        app_id: appId,
      });
    }
  }

  async checkpoint(appId: string, source: WorkspaceSource, message?: string) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    try {
      await retryPreparation(() =>
        this.workspace.prepare(sandbox, source, { deadline }),
      );
      return await this.workspace.checkpoint(sandbox, message);
    } catch (error) {
      const targetError =
        classifySandboxFailure(error).kind === "outcome_unknown"
          ? new VibeEasyError("execution.outcome_unknown", {
              cause: error,
            })
          : error;
      throw enrichError(targetError, {
        provider: "cloudflare",
        provider_operation: "sandbox.checkpoint",
        phase: "workspace_checkpoint",
        app_id: appId,
      });
    }
  }

  async exec(
    appId: string,
    source: WorkspaceSource,
    argv: [string, ...string[]],
  ) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    try {
      await retryPreparation(() =>
        this.workspace.prepare(sandbox, source, { deadline }),
      );
      const timeoutMs = deadline.remainingMs(EXEC_DEFAULT_CAP_MS);
      return await runCommand(sandbox, argv, { timeoutMs });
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
        app_id: appId,
      });
    }
  }

  async readFile(appId: string, source: WorkspaceSource, path: string) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
    );
    return readWorkspaceFile(sandbox, path);
  }

  async writeFile(
    appId: string,
    source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
    );
    await writeWorkspaceFile(sandbox, path, bytes);
  }

  async listFiles(appId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(appId);
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
    );
    return listWorkspaceFiles(sandbox, path);
  }

  logs(appId: string) {
    return getDevServerLogs(this.sandbox(appId));
  }

  async processes(appId: string) {
    const procs = await this.sandbox(appId).listProcesses();
    return procs.map((p) => ({
      id: p.id,
      pid: p.pid,
      state: p.state,
      command: [...p.command],
      cwd: p.cwd ?? "",
    }));
  }
}
