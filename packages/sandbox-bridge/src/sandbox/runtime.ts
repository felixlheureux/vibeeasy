import { getSandbox, Sandbox, type ISandbox } from "@cloudflare/sandbox";

export type SandboxInstance = ISandbox & {
  fetch(request: Request): Promise<Response>;
  setKeepAlive(keepAlive: boolean): Promise<void>;
};

export interface SandboxEnv {
  Sandbox: DurableObjectNamespace<Sandbox<any>>;
  API_SECRET?: string | undefined;
  SANDBOX_ACCESS_SECRET?: string | undefined;
  PREVIEW_SECRET?: string | undefined; // backward compat fallback
  GITHUB_TOKEN?: string | undefined;
  LOCAL_DEV_AUTH_BYPASS?: string | undefined;
  SANDBOX_SLEEP_AFTER?: string | undefined;
  sandboxFactory?: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | undefined;
  [key: string]: unknown;
}

let customFactory: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | null = null;

export function setSandboxFactory(factory: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | null): void {
  customFactory = factory;
}

export function getSandboxInstance(
  env: SandboxEnv,
  workspaceId: string,
  options?: { sleepAfter?: string | number }
): SandboxInstance {
  if (env.sandboxFactory) {
    return env.sandboxFactory(env, workspaceId);
  }
  if (customFactory) {
    return customFactory(env, workspaceId);
  }
  const sleepAfter = options?.sleepAfter ?? env.SANDBOX_SLEEP_AFTER ?? "2m";
  return getSandbox(env.Sandbox, workspaceId, { sleepAfter }) as unknown as SandboxInstance;
}

/**
 * Requires long-running workspace operations for a sandbox
 * to be serialized. setKeepAlive is sandbox-global, not
 * an operation-scoped lease.
 *
 * TODO: If concurrent operations on the same workspace are introduced,
 * replace with a reference-counted lease.
 */
export async function withKeepAlive<T>(
  sandbox: SandboxInstance,
  fn: () => Promise<T>
): Promise<T> {
  await sandbox.setKeepAlive(true);
  try {
    return await fn();
  } finally {
    await sandbox.setKeepAlive(false);
  }
}
