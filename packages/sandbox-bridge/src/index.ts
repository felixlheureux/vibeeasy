import { Sandbox as BaseSandbox, ContainerProxy as BaseContainerProxy } from "@cloudflare/sandbox";
import { createApp } from "./http/app.js";
import type { SandboxEnv } from "./sandbox/runtime.js";
import { getScopedInstallationToken } from "./platform/github.js";
import { getSandboxAllowedRepositoryById } from "./sandbox/workspace.js";

/**
 * Dynamic outbound handler for GitHub Git operations.
 * Validates request strictly against the allowed repository smart-HTTP path
 * and attaches a repository-scoped GitHub installation token via HTTP Basic auth.
 */
export async function authenticatedGithubHandler(
  request: Request,
  env: SandboxEnv,
  ctx: { containerId: string; className?: string; params?: any }
): Promise<Response> {
  const url = new URL(request.url);
  const allowedRepository = ctx.params?.allowedRepository || getSandboxAllowedRepositoryById(ctx.containerId);
  if (!allowedRepository) {
    return new Response("Forbidden: no repository policy configured for container", { status: 403 });
  }

  // Validate Git smart-HTTP repository path exactly:
  // const base = `/${allowedRepository}.git`;
  // allowed = path === base || path.startsWith(base + "/");
  const path = url.pathname;
  const base = `/${allowedRepository}.git`;
  const allowed = path === base || path.startsWith(base + "/");
  if (!allowed) {
    return new Response(`Forbidden: container is only authorized to access ${allowedRepository}`, { status: 403 });
  }

  const token = await getScopedInstallationToken(env, allowedRepository);
  const headers = new Headers(request.headers);
  const basicAuth = btoa(`x-access-token:${token}`);
  headers.set("Authorization", `Basic ${basicAuth}`);

  return fetch(new Request(request, { headers }));
}

export class ContainerProxy extends BaseContainerProxy {
  override async fetch(request: Request): Promise<Response> {
    const hostname = new URL(request.url).hostname;
    const props = (this as any).ctx?.props;
    const override = props?.outboundByHostOverrides?.[hostname];
    if (override && override.method === "authenticatedGithub") {
      const handlerCtx = {
        containerId: props.containerId ?? "",
        className: props.className ?? "",
        params: override.params,
      };
      return await authenticatedGithubHandler(request, (this as any).env, handlerCtx);
    }
    return await super.fetch(request);
  }
}

export class Sandbox extends BaseSandbox {
  static override outboundHandlers = {
    ...((BaseSandbox as any).outboundHandlers ?? {}),
    authenticatedGithub: authenticatedGithubHandler,
  };
}

export default {
  async fetch(request: Request, env: SandboxEnv, ctx: ExecutionContext): Promise<Response> {
    const app = createApp(env);
    return await app.fetch(request, env, ctx);
  },
};
