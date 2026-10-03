import { WorkerEntrypoint } from "cloudflare:workers";
import { z } from "zod";
import { type Env, getRuntimeConfig } from "../env.js";
import { createGitHubClient } from "../github/client.js";
import { requestTelemetry } from "../observability.js";

// Newly generated repositories can briefly return 404 from Git smart HTTP
// after their REST refs are visible. Only read-only upload-pack requests are
// retried; Git commands still own their own outcome and deadline.
const SMART_HTTP_READ_RETRY_MS = [0, 500, 1_000, 2_000] as const;

// Trusted, persisted provider identity; never derived from a container request.
export const GitRepositoryPolicySchema = z
  .object({
    allowedRepository: z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/),
    repositoryId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
export type GitRepositoryPolicy = z.infer<typeof GitRepositoryPolicySchema>;

export class GitEgress extends WorkerEntrypoint<
  Env,
  { policy: GitRepositoryPolicy | null }
> {
  fetch(request: Request): Promise<Response> {
    return authenticatedGithubHandler(request, this.env, this.ctx.props.policy);
  }
}

/** The only credential injection path. Incoming HTTP becomes verified HTTPS. */
export async function authenticatedGithubHandler(
  request: Request,
  env: Env,
  policy: unknown,
): Promise<Response> {
  const telemetry = requestTelemetry(env).child({
    provider: "github",
    provider_operation: "git_outbound",
  });
  try {
    const url = new URL(request.url);
    const parsed = GitRepositoryPolicySchema.safeParse(policy);
    if (!parsed.success)
      return new Response("Forbidden: invalid repository policy", {
        status: 403,
      });
    const { allowedRepository, repositoryId } = parsed.data;
    const path = url.pathname;
    const base = `/${allowedRepository}.git`;
    const advertisement =
      request.method === "GET" &&
      path === `${base}/info/refs` &&
      url.searchParams.size === 1 &&
      ["git-upload-pack", "git-receive-pack"].includes(
        url.searchParams.get("service") ?? "",
      );
    const upload =
      request.method === "POST" &&
      path === `${base}/git-upload-pack` &&
      !url.search;
    const receive =
      request.method === "POST" &&
      path === `${base}/git-receive-pack` &&
      !url.search;
    if (
      url.protocol !== "http:" ||
      url.hostname !== "github.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      !(advertisement || upload || receive)
    ) {
      telemetry.warn("github.policy_denied", {
        error_code: "repository_path_denied",
      });
      return new Response("Forbidden: repository request denied", {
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

    // Stream pack bodies. Only the bodyless read advertisement is replayable;
    // upload-pack POST is read-only but retaining its arbitrary body is unsafe.
    const fetchInit: RequestInit & { duplex: "half" } = {
      duplex: "half",
      method: request.method,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(
        getRuntimeConfig(env).workspace.gitOperationTimeoutMs,
      ),
    };
    if (request.body) fetchInit.body = request.body;
    const retryRead =
      advertisement && url.searchParams.get("service") === "git-upload-pack";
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
      await response.body?.cancel();
      return new Response("GitHub redirect refused", { status: 502 });
    }
    return response;
  } catch (err: unknown) {
    telemetry.capture(err);
    return new Response("GitHub proxy failed", { status: 502 });
  }
}
