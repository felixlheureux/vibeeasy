import { createApp } from "./http/app.js";
import type { SandboxEnv } from "./sandbox/runtime.js";

// Re-export official Cloudflare Sandbox and ContainerProxy classes
export { Sandbox, ContainerProxy } from "@cloudflare/sandbox";

export default {
  async fetch(request: Request, env: SandboxEnv, ctx: ExecutionContext): Promise<Response> {
    const app = createApp(env);
    return await app.fetch(request, env, ctx);
  },
};
