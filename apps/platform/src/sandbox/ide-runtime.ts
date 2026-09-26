import type { Env } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type { WorkspaceRuntime, WorkspaceSource } from "../ide/runtime.js";
import { OperationDeadline } from "./deadlines.js";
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
    private readonly sandboxForProject: (
      env: Env,
      projectId: string,
    ) => SandboxInstance = getSandboxInstance,
    private readonly workspace: Pick<
      WorkspaceManager,
      "inspect" | "ensure" | "checkpoint" | "prepare"
    > = new WorkspaceManager(),
  ) {}

  private sandbox(projectId: string) {
    return this.sandboxForProject(this.env, projectId);
  }

  inspect(projectId: string) {
    return this.workspace.inspect(this.sandbox(projectId));
  }

  async ensure(projectId: string, source: WorkspaceSource) {
    const sandbox = this.sandbox(projectId);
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
        project_id: projectId,
      });
    }
  }

  async checkpoint(
    projectId: string,
    source: WorkspaceSource,
    message?: string,
  ) {
    const sandbox = this.sandbox(projectId);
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
        project_id: projectId,
      });
    }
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
      ? OperationDeadline.fromDeadline(limits.deadlineMs)
      : new OperationDeadline();
    try {
      await retryPreparation(() =>
        this.workspace.prepare(sandbox, source, { deadline }),
      );
      const headroomMs = limits?.headroomMs ?? 1_000;
      deadline.ensureHeadroom(headroomMs + 1);
      const timeoutMs = Math.min(
        limits?.commandTimeoutMs ?? 60_000,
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
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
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
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
    );
    await writeWorkspaceFile(sandbox, path, bytes);
  }

  async listFiles(projectId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(projectId);
    const deadline = new OperationDeadline();
    await retryPreparation(() =>
      this.workspace.prepare(sandbox, source, { deadline }),
    );
    return listWorkspaceFiles(sandbox, path);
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
