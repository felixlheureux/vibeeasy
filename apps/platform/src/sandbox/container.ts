import { Sandbox as BaseSandbox, ContainerProxy } from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import { createGitHubClient } from "../github/client.js";
import { requestTelemetry } from "../observability.js";

type CloudflareSandboxEnv = Env & {
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
};

/**
 * Keep VibeEasy's scoped backup credential names canonical at the Worker
 * boundary. The Sandbox SDK currently discovers these provider-specific names
 * directly from its Durable Object environment, so translate only here.
 */
export function createCloudflareSandboxEnv(env: Env): CloudflareSandboxEnv {
  return Object.assign(Object.create(env) as Env, {
    R2_ACCESS_KEY_ID: env.R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: env.R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY,
  }) as CloudflareSandboxEnv;
}

/**
 * Dynamic outbound handler for GitHub Git operations.
 * Validates request strictly against the allowed repository smart-HTTP path
 * and attaches a repository-scoped GitHub installation token via HTTP Basic auth.
 */
export async function authenticatedGithubHandler(
  request: Request,
  env: Env,
  ctx: {
    containerId: string;
    className?: string;
    params?: unknown;
  },
): Promise<Response> {
  const telemetry = requestTelemetry(env).child({
    provider: "github",
    provider_operation: "git_outbound",
  });
  try {
    const url = new URL(request.url);
    const params =
      typeof ctx.params === "object" && ctx.params !== null
        ? (ctx.params as Record<string, unknown>)
        : {};
    const allowedRepository = params.allowedRepository;
    if (typeof allowedRepository !== "string" || !allowedRepository) {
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

    const repositoryId = params.repositoryId;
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

export class Sandbox extends BaseSandbox {
  override defaultPort = 5173;

  constructor(
    ctx: ConstructorParameters<typeof BaseSandbox>[0],
    env: Env,
  ) {
    super(ctx, createCloudflareSandboxEnv(env));
  }
}

Sandbox.outboundHandlers = {
  authenticatedGithub: authenticatedGithubHandler,
};

export { ContainerProxy };
