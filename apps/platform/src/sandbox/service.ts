import { type Database, schema } from "@vibeeasy/db";
import { parseId } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { type Actor, AppError, type AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { readWorkspaceFile, writeWorkspaceFile } from "./files.js";
import { runCommand } from "./processes.js";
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
      "inspect" | "ensure" | "checkpoint"
    > = new WorkspaceManager(),
  ) {}

  private async authorizedSandbox(actor: Actor, appPublicId: string) {
    await this.apps.get(actor, appPublicId);
    const appId = parseId("app", appPublicId);
    return { appId, sandbox: this.sandboxForApp(this.env, appId) };
  }

  async state(actor: Actor, appPublicId: string) {
    const { appId, sandbox } = await this.authorizedSandbox(actor, appPublicId);
    const state = await this.workspace.inspect(sandbox);
    return { workspace: { workspace_id: appId, ...state } };
  }

  async ensure(actor: Actor, appPublicId: string, origin: string) {
    const { appId, sandbox } = await this.authorizedSandbox(actor, appPublicId);
    const [repository] = await this.db
      .select({
        fullName: schema.repositories.fullName,
        branch: schema.repositories.developmentBranch,
      })
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, appId))
      .limit(1);
    if (!repository)
      throw new AppError(
        "APP_PROVISIONING",
        409,
        "App source is not ready yet.",
      );
    const state = await withKeepAlive(sandbox, () =>
      this.workspace.ensure(sandbox, {
        repository_full_name: repository.fullName,
        branch: repository.branch,
      }),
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

  async checkpoint(actor: Actor, appPublicId: string, message?: string) {
    const { sandbox } = await this.authorizedSandbox(actor, appPublicId);
    return withKeepAlive(sandbox, () =>
      this.workspace.checkpoint(sandbox, message),
    );
  }

  async exec(actor: Actor, appPublicId: string, argv: [string, ...string[]]) {
    const { sandbox } = await this.authorizedSandbox(actor, appPublicId);
    return withKeepAlive(sandbox, () => runCommand(sandbox, argv));
  }

  async readFile(actor: Actor, appPublicId: string, path: string) {
    const { sandbox } = await this.authorizedSandbox(actor, appPublicId);
    return readWorkspaceFile(sandbox, path);
  }

  async writeFile(
    actor: Actor,
    appPublicId: string,
    path: string,
    bytes: Uint8Array,
  ) {
    const { sandbox } = await this.authorizedSandbox(actor, appPublicId);
    await writeWorkspaceFile(sandbox, path, bytes);
  }
}
