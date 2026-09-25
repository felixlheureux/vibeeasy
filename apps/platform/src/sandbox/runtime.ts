import { getSandbox, type ISandbox } from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import type { WorkspaceComputeControl } from "../ide/runtime.js";

export type SandboxInstance = ISandbox & {
  fetch(request: Request): Promise<Response>;
  setKeepAlive(keepAlive: boolean): Promise<void>;
  destroy(): Promise<void>;
};

export function getSandboxInstance(
  env: Env,
  projectId: string,
): SandboxInstance {
  return getSandbox(env.Sandbox, projectId, {
    sleepAfter: env.SANDBOX_SLEEP_AFTER ?? "2m",
  }) as SandboxInstance;
}

export class CloudflareWorkspaceComputeControl
  implements WorkspaceComputeControl
{
  constructor(
    private readonly env: Env,
    private readonly sandboxForProject: (
      env: Env,
      projectId: string,
    ) => SandboxInstance = getSandboxInstance,
  ) {}

  async destroy(projectId: string): Promise<void> {
    await this.sandboxForProject(this.env, projectId).destroy();
  }
}

// Keepalive applies to the whole Sandbox. Serialize concurrent mutations before
// using this helper for multiple callers of the same project.
export async function withKeepAlive<T>(
  sandbox: SandboxInstance,
  action: () => Promise<T>,
): Promise<T> {
  await sandbox.setKeepAlive(true);
  try {
    return await action();
  } finally {
    await sandbox.setKeepAlive(false);
  }
}
