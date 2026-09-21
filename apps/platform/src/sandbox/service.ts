import { type Database, schema } from "@vibeeasy/db";
import { parseId } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import type { Actor, AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import {
  listWorkspaceFiles,
  readWorkspaceFile,
  writeWorkspaceFile,
} from "./files.js";
import type { WorkspaceSpec } from "./git.js";
import { getDevServerLogs, runCommand } from "./processes.js";
import {
  getSandboxInstance,
  type SandboxInstance,
  withKeepAlive,
} from "./runtime.js";
import { createWorkspaceToken } from "./tokens.js";
import { WorkspaceManager } from "./workspace.js";

export class SandboxService {
  constructor(
    private readonly db: Database,
    private readonly apps: AppsService,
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

  /**
   * Authorizes the actor for the app AND loads repository metadata needed
   * for workspace hydration. Every operation that touches the checkout
   * (read, write, exec, checkpoint) must call this so a cold/recycled
   * Sandbox transparently recovers from durable GitHub source.
   */
  private async authorizedWorkspace(actor: Actor, appPublicId: string) {
    await this.apps.get(actor, appPublicId);
    const appId = parseId("app", appPublicId);
    const sandbox = this.sandboxForApp(this.env, appId);
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        branch: schema.repositories.developmentBranch,
        providerRepositoryNumber: schema.repositories.providerRepositoryNumber,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, appId))
      .limit(1);
    if (!repository) throw new VibeEasyError("app.provisioning");
    if (
      !repository.providerRepositoryNumber ||
      !Number.isSafeInteger(repository.providerRepositoryNumber) ||
      repository.providerRepositoryNumber <= 0
    ) {
      throw new VibeEasyError("app.provisioning");
    }
    const spec: WorkspaceSpec = {
      repository_full_name: repository.fullName,
      branch: repository.branch,
      repository_id: repository.providerRepositoryNumber,
    };
    return { appId, sandbox, spec };
  }

  /**
   * Observation-only: inspects current runtime reality.
   * Does NOT hydrate or wake stopped compute.
   */
  async state(actor: Actor, appPublicId: string) {
    await this.apps.get(actor, appPublicId);
    const appId = parseId("app", appPublicId);
    const sandbox = this.sandboxForApp(this.env, appId);
    const state = await this.workspace.inspect(sandbox);
    return { workspace: { workspace_id: appId, ...state } };
  }

  /**
   * Full ensure: hydrate + install dependencies + start dev server + preview token.
   */
  async ensure(actor: Actor, appPublicId: string, origin: string) {
    const { appId, sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    const state = await withKeepAlive(sandbox, () =>
      this.workspace.ensure(sandbox, spec),
    );
    if (!this.env.SANDBOX_ACCESS_SECRET)
      throw new Error("SANDBOX_ACCESS_SECRET is not configured");
    const token = await createWorkspaceToken(
      appId,
      this.env.SANDBOX_ACCESS_SECRET,
    );
    return {
      workspace: { workspace_id: appId, ...state },
      sandbox_url: `${origin}/s/${token}/`,
      timings_ms: state.timings_ms,
    };
  }

  /**
   * Checkpoints working tree to vibeeasy/dev.
   * Hydrates first so a cold/recycled Sandbox transparently recovers.
   */
  async checkpoint(actor: Actor, appPublicId: string, message?: string) {
    const { sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, spec);
      return this.workspace.checkpoint(sandbox, message);
    });
  }

  /**
   * Executes an arbitrary command in the workspace.
   * Hydrates first so a cold/recycled Sandbox transparently recovers.
   */
  async exec(actor: Actor, appPublicId: string, argv: [string, ...string[]]) {
    const { sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    return withKeepAlive(sandbox, async () => {
      await this.workspace.hydrate(sandbox, spec);
      const result = await runCommand(sandbox, argv);
      if (result.timed_out)
        throw new VibeEasyError("execution.outcome_unknown");
      return result;
    });
  }

  /**
   * Reads a file from the workspace.
   * Hydrates first so a cold/recycled Sandbox transparently recovers.
   */
  async readFile(actor: Actor, appPublicId: string, path: string) {
    const { sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    await this.workspace.hydrate(sandbox, spec);
    return readWorkspaceFile(sandbox, path);
  }

  /**
   * Writes a file to the workspace.
   * Hydrates first so a cold/recycled Sandbox transparently recovers.
   */
  async writeFile(
    actor: Actor,
    appPublicId: string,
    path: string,
    bytes: Uint8Array,
  ) {
    const { sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    await this.workspace.hydrate(sandbox, spec);
    await writeWorkspaceFile(sandbox, path, bytes);
  }

  /**
   * Lists files in the workspace.
   * Hydrates first so a cold/recycled Sandbox transparently recovers.
   */
  async listFiles(actor: Actor, appPublicId: string, relativePath?: string) {
    const { sandbox, spec } = await this.authorizedWorkspace(
      actor,
      appPublicId,
    );
    await this.workspace.hydrate(sandbox, spec);
    return listWorkspaceFiles(sandbox, relativePath);
  }

  /**
   * Observation-only: returns dev server logs without waking compute.
   */
  async logs(actor: Actor, appPublicId: string) {
    await this.apps.get(actor, appPublicId);
    const appId = parseId("app", appPublicId);
    const sandbox = this.sandboxForApp(this.env, appId);
    return getDevServerLogs(sandbox);
  }

  /**
   * Observation-only: lists running processes without waking compute.
   */
  async processes(actor: Actor, appPublicId: string) {
    await this.apps.get(actor, appPublicId);
    const appId = parseId("app", appPublicId);
    const sandbox = this.sandboxForApp(this.env, appId);
    const procs = await sandbox.listProcesses();
    return procs.map((p) => ({
      id: p.id,
      pid: p.pid,
      state: p.state,
      command: p.command,
      cwd: p.cwd,
    }));
  }
}
