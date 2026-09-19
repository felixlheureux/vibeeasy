import { getSandbox, Sandbox, type ISandbox } from "@cloudflare/sandbox";

export type SandboxInstance = ISandbox & {
  fetch(request: Request): Promise<Response>;
};

export interface SandboxEnv {
  Sandbox: DurableObjectNamespace<Sandbox<any>>;
  API_SECRET?: string | undefined;
  SANDBOX_ACCESS_SECRET?: string | undefined;
  PREVIEW_SECRET?: string | undefined; // backward compat fallback
  GITHUB_TOKEN?: string | undefined;
  LOCAL_DEV_AUTH_BYPASS?: string | undefined;
  sandboxFactory?: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | undefined;
  [key: string]: unknown;
}

let customFactory: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | null = null;

export function setSandboxFactory(factory: ((env: SandboxEnv, workspaceId: string) => SandboxInstance) | null): void {
  customFactory = factory;
}

export function getSandboxInstance(env: SandboxEnv, workspaceId: string): SandboxInstance {
  if (env.sandboxFactory) {
    return env.sandboxFactory(env, workspaceId);
  }
  if (customFactory) {
    return customFactory(env, workspaceId);
  }
  return getSandbox(env.Sandbox, workspaceId) as unknown as SandboxInstance;
}
