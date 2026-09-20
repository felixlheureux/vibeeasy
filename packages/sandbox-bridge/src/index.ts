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
  try {
    const url = new URL(request.url);
    const allowedRepository = ctx.params?.allowedRepository || getSandboxAllowedRepositoryById(ctx.containerId);
    if (!allowedRepository) {
      console.error(`[outbound-github] Forbidden: no repository policy configured for container ${ctx.containerId}`);
      return new Response("Forbidden: no repository policy configured for container", { status: 403 });
    }

    // Validate Git smart-HTTP repository path (allowing with or without .git suffix):
    const path = url.pathname;
    const baseWithGit = `/${allowedRepository}.git`;
    const baseWithoutGit = `/${allowedRepository}`;
    const allowed =
      path === baseWithGit ||
      path.startsWith(baseWithGit + "/") ||
      path === baseWithoutGit ||
      path.startsWith(baseWithoutGit + "/");

    if (!allowed) {
      console.error(`[outbound-github] Forbidden: request path '${path}' not allowed for repo '${allowedRepository}'`);
      return new Response(`Forbidden: container is only authorized to access ${allowedRepository}`, { status: 403 });
    }

    const token = await getScopedInstallationToken(env, allowedRepository);
    const headers = new Headers(request.headers);
    const basicAuth = btoa(`x-access-token:${token}`);
    headers.set("Authorization", `Basic ${basicAuth}`);

    // Always connect to GitHub securely over https from the worker
    const targetURL = new URL(request.url);
    targetURL.protocol = "https:";
    // TODO : Variables like that should be config, not magic values
    targetURL.hostname = "github.com";

    headers.delete("host");
    headers.set("Host", "github.com");

    let bodyBytes: ArrayBuffer | null = null;
    if (request.method !== "GET" && request.method !== "HEAD") {
      bodyBytes = await request.arrayBuffer();
      if (bodyBytes.byteLength > 0) {
        headers.set("Content-Length", String(bodyBytes.byteLength));
      }
    }

    const maxAttempts = 5;
    let delayMs = 1500;
    let lastResponse: Response | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const fetchHeaders = new Headers(headers);
      const fetchInit: RequestInit = {
        method: request.method,
        headers: fetchHeaders,
        redirect: "follow",
      };
      if (bodyBytes && bodyBytes.byteLength > 0) {
        fetchInit.body = bodyBytes;
      }

      const resp = await fetch(new Request(targetURL.toString(), fetchInit));

      if (resp.status === 429 || resp.status === 503) {
        lastResponse = resp;
        const retryAfterHeader = resp.headers.get("retry-after");
        let waitMs = delayMs;
        if (retryAfterHeader) {
          const parsed = parseInt(retryAfterHeader, 10);
          if (!isNaN(parsed) && parsed > 0) {
            waitMs = parsed * 1000;
          }
        }
        console.warn(
          `[outbound-github] GitHub returned ${resp.status} on ${targetURL.pathname}, backing off for ${waitMs}ms (attempt ${attempt}/${maxAttempts})...`
        );
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          delayMs = Math.min(delayMs * 2, 10000);
          continue;
        }
      }

      return resp;
    }

    return lastResponse!;
  } catch (err: any) {
    console.error(`[outbound-github] Internal error handling GitHub request: ${err.message}`, err);
    return new Response(`Internal error: ${err.message}`, { status: 500 });
  }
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
  override defaultPort = 5173;
}
(Sandbox as any).prototype.defaultPort = 5173;
(BaseSandbox as any).prototype.defaultPort = 5173;

// Register outbound handler via setter so it populates outboundHandlersRegistry
(Sandbox as any).outboundHandlers = {
  authenticatedGithub: authenticatedGithubHandler,
};
(BaseSandbox as any).outboundHandlers = {
  authenticatedGithub: authenticatedGithubHandler,
};

export default {
  async fetch(request: Request, env: SandboxEnv, ctx: ExecutionContext): Promise<Response> {
    const app = createApp(env);
    return await app.fetch(request, env, ctx);
  },
};
