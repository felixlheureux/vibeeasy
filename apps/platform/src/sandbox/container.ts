import {
  ContainerProxy as BaseContainerProxy,
  Sandbox as BaseSandbox,
} from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import { createGitHubClient } from "../github/client.js";
import { requestTelemetry } from "../observability.js";

/**
 * Dynamic outbound handler for GitHub Git operations.
 * Validates request strictly against the allowed repository smart-HTTP path
 * and attaches a repository-scoped GitHub installation token via HTTP Basic auth.
 */
export async function authenticatedGithubHandler(
  request: Request,
  env: Env,
  ctx: { containerId: string; className?: string; params?: any },
): Promise<Response> {
  const telemetry = requestTelemetry(env).child({
    provider: "github",
    provider_operation: "git_outbound",
  });
  try {
    const url = new URL(request.url);
    const allowedRepository = ctx.params?.allowedRepository;
    if (!allowedRepository) {
      telemetry.warn("github.policy_denied", {
        error_code: "repository_policy_missing",
      });
      return new Response(
        "Forbidden: no repository policy configured for container",
        { status: 403 },
      );
    }

    // Validate the exact Git smart-HTTP repository path.
    const path = url.pathname;
    const baseWithGit = `/${allowedRepository}.git`;
    const allowed = path === baseWithGit || path.startsWith(`${baseWithGit}/`);

    if (!allowed) {
      telemetry.warn("github.policy_denied", {
        error_code: "repository_path_denied",
      });
      return new Response(
        `Forbidden: container is only authorized to access ${allowedRepository}`,
        { status: 403 },
      );
    }

    const repositoryId: unknown = ctx.params?.repositoryId;
    if (
      typeof repositoryId !== "number" ||
      !Number.isSafeInteger(repositoryId) ||
      repositoryId <= 0
    ) {
      telemetry.warn("github.policy_denied", {
        error_code: "repository_id_invalid",
      });
      return new Response("Forbidden: invalid repository policy", {
        status: 403,
      });
    }
    const github = createGitHubClient(env);
    const token = await github.getScopedInstallationToken(repositoryId);
    const headers = new Headers(request.headers);
    const basicAuth = btoa(`x-access-token:${token}`);
    headers.set("Authorization", `Basic ${basicAuth}`);

    // Always connect to GitHub securely over https from the worker
    const targetURL = new URL(request.url);
    targetURL.protocol = "https:";
    targetURL.hostname = "github.com";
    targetURL.port = "";
    targetURL.username = "";
    targetURL.password = "";
    targetURL.hash = "";

    headers.delete("host");
    headers.set("Host", "github.com");

    let bodyBytes: ArrayBuffer | null = null;
    if (request.method !== "GET" && request.method !== "HEAD") {
      bodyBytes = await request.arrayBuffer();
      if (bodyBytes.byteLength > 0) {
        headers.set("Content-Length", String(bodyBytes.byteLength));
      }
    }

    const fetchInit: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    };
    if (bodyBytes && bodyBytes.byteLength > 0) fetchInit.body = bodyBytes;
    const response = await fetch(new Request(targetURL.toString(), fetchInit));
    // A redirect could send the authorization header to another host or repository.
    if (response.status >= 300 && response.status < 400) {
      return new Response("GitHub redirect refused", { status: 502 });
    }
    return response;
  } catch (err: unknown) {
    telemetry.capture(err);
    return new Response("GitHub proxy failed", { status: 502 });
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
      return await authenticatedGithubHandler(
        request,
        (this as any).env,
        handlerCtx,
      );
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
