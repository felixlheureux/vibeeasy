import { Sandbox as BaseSandbox, ContainerProxy } from "@cloudflare/sandbox";
import type { Env } from "../env.js";
import { createGitHubClient } from "../github/client.js";
import { requestTelemetry } from "../observability.js";

// Newly generated repositories can briefly return 404 from Git smart HTTP
// after their REST refs are visible. Only read-only upload-pack requests are
// retried; Git commands still own their own outcome and deadline.
const SMART_HTTP_READ_RETRY_MS = [0, 500, 1_000, 2_000] as const;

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
    const tokenStarted = Date.now();
    telemetry.info("github.git_outbound_phase", {
      phase: "token_start",
      duration_ms: 0,
    });
    const token = await github.getScopedInstallationToken(repositoryId);
    telemetry.info("github.git_outbound_phase", {
      phase: "token_acquired",
      duration_ms: Date.now() - tokenStarted,
    });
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

    const requestSignal = AbortSignal.timeout(20_000);
    const fetchInit: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
      signal: requestSignal,
    };
    if (bodyBytes && bodyBytes.byteLength > 0) fetchInit.body = bodyBytes;
    const retryRead =
      (request.method === "GET" &&
        path.endsWith("/info/refs") &&
        url.searchParams.get("service") === "git-upload-pack") ||
      (request.method === "POST" && path.endsWith("/git-upload-pack"));
    let response: Response | undefined;
    for (const [attempt, delayMs] of SMART_HTTP_READ_RETRY_MS.entries()) {
      if (attempt > 0) {
        if (!retryRead || response?.status !== 404) break;
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      response = await fetch(new Request(targetURL.toString(), fetchInit));
      if (response.status !== 404 || !retryRead) break;
    }
    if (!response) throw new Error("GitHub read request was not sent");
    telemetry.info("github.git_outbound_phase", {
      phase: "fetch_complete",
      duration_ms: Date.now() - tokenStarted,
      response_status: response.status,
    });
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

  constructor(ctx: ConstructorParameters<typeof BaseSandbox>[0], env: Env) {
    super(ctx, env);
  }
}

Sandbox.outboundHandlers = {
  authenticatedGithub: authenticatedGithubHandler,
};

export { ContainerProxy };
