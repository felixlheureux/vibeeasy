import { getSandbox, type ISandbox } from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import type { WorkspaceComputeControl } from "../ide/runtime.js";

export type SandboxInstance = ISandbox & {
  fetch(request: Request): Promise<Response>;
  setKeepAlive(keepAlive: boolean): Promise<void>;
  destroy(): Promise<void>;
};

export function getSandboxInstance(env: Env, appId: string): SandboxInstance {
  return getSandbox(env.Sandbox, appId, {
    sleepAfter: env.SANDBOX_SLEEP_AFTER ?? "2m",
  }) as SandboxInstance;
}

export class CloudflareWorkspaceComputeControl
  implements WorkspaceComputeControl
{
  constructor(
    private readonly env: Env,
    private readonly sandboxForApp: (
      env: Env,
      appId: string,
    ) => SandboxInstance = getSandboxInstance,
  ) {}

  async destroy(appId: string): Promise<void> {
    await this.sandboxForApp(this.env, appId).destroy();
  }
}

// Keepalive applies to the whole Sandbox. Serialize concurrent mutations before
// using this helper for multiple callers of the same app.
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
