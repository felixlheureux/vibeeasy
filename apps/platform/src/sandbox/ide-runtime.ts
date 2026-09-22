import type { Env } from "../env.js";
import type { WorkspaceRuntime, WorkspaceSource } from "../ide/runtime.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import { getDevServerLogs, runCommand } from "./processes.js";
import {
  getSandboxInstance,
  type SandboxInstance,
  withKeepAlive,
} from "./runtime.js";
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
      "inspect" | "ensure" | "checkpoint" | "hydrate"
    > = new WorkspaceManager(),
  ) {}

  private sandbox(appId: string) {
    return this.sandboxForApp(this.env, appId);
  }

  inspect(appId: string) {
    return this.workspace.inspect(this.sandbox(appId));
  }

  ensure(appId: string, source: WorkspaceSource) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, () => this.workspace.ensure(sandbox, source));
  }

  checkpoint(appId: string, source: WorkspaceSource, message?: string) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, source);
      return this.workspace.checkpoint(sandbox, message);
    });
  }

  exec(appId: string, source: WorkspaceSource, argv: [string, ...string[]]) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, source);
      return runCommand(sandbox, argv);
    });
  }

  readFile(appId: string, source: WorkspaceSource, path: string) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, source);
      return readWorkspaceFile(sandbox, path);
    });
  }

  writeFile(
    appId: string,
    source: WorkspaceSource,
    path: string,
    bytes: Uint8Array,
  ) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, source);
      await writeWorkspaceFile(sandbox, path, bytes);
    });
  }

  listFiles(appId: string, source: WorkspaceSource, path?: string) {
    const sandbox = this.sandbox(appId);
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, source);
      return listWorkspaceFiles(sandbox, path);
    });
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
