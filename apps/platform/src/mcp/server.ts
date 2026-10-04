import { createMcpProtectedRequestHandler } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { agentScopes } from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { CloudflareBrowserRuntime } from "../browser/cloudflare-runtime.js";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import { registerBrowserMcpTools } from "../browser/mcp.js";
import { createBrowserQuota } from "../browser/quota.js";
import { BrowserService } from "../browser/service.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { registerIdeMcpTools } from "../ide/mcp.js";
import { createPreviewUrlIssuer } from "../ide/preview-token.js";
import { HeadlessIdeService } from "../ide/service.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import { registerProjectsMcpTools } from "../projects/mcp.js";
import { ProjectsService } from "../projects/service.js";
import { CloudflareCodeIntelligenceRuntime } from "../sandbox/code-intelligence.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "../sandbox/development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "../sandbox/development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { MCP_SERVER_INSTRUCTIONS } from "./instructions.js";
import { createMcpToolRunner, type McpToolRunner } from "./runner.js";

export async function handleMcp(
  request: Request,
  env: Env,
  telemetry: Telemetry,
): Promise<Response> {
  const authBase = env.BETTER_AUTH_URL ?? "http://localhost:8788";
  const issuer =
    (env as { AUTH_ISSUER_URL?: string }).AUTH_ISSUER_URL ??
    new URL("/api/auth", authBase).toString();
  const audience =
    (env as { MCP_RESOURCE_URL?: string }).MCP_RESOURCE_URL ??
    new URL("/mcp", request.url).toString();
  const jwksUrl =
    (env as { AUTH_JWKS_URL?: string }).AUTH_JWKS_URL ??
    new URL("/api/auth/jwks", authBase).toString();

  const protectedHandler = createMcpProtectedRequestHandler(
    {
      issuer,
      audience,
      jwksUrl,
      challengeScopes: [...agentScopes],
    },
    async (authorizedRequest, claims) => {
      if (!claims.sub) throw new VibeEasyError("auth.required");

      const actor: Principal = { userId: claims.sub };
      const scopes = new Set(
        typeof claims.scope === "string" ? claims.scope.split(" ") : [],
      );
      const actorTelemetry = telemetry.child({
        actor_id: String(actor.userId),
      });
      const db = createDb(env);
      const activeTools = new Set<Promise<unknown>>();
      let cleanup: Promise<void> | undefined;
      const closeDatabase = () =>
        (cleanup ??= (async () => {
          // Disconnect is not rollback: let already-started actions settle before releasing their DB.
          await Promise.allSettled([...activeTools]);
          await db.$client.end();
        })());
      let streaming = false;
      try {
        const github = {
          ensureRepository: (
            projectId: string,
            name: string,
            sourceRepository: string,
          ) =>
            createGitHubClient(env).ensureRepository(
              projectId,
              name,
              sourceRepository,
            ),
        };
        const projects = new ProjectsService(
          db,
          github,
          getQuotaPolicy(env).projects,
        );
        const ide = new HeadlessIdeService(
          db,
          projects,
          new CloudflareWorkspaceRuntime(
            env,
            undefined,
            undefined,
            undefined,
            createDevelopmentDbRecovery(db, env),
          ),
          createWorkspaceCoordinator(
            env.PROJECT_COORDINATOR,
            getRuntimeConfig(env).coordinator,
          ),
          createPreviewUrlIssuer({
            sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET ?? "",
            previewBaseHost:
              env.PREVIEW_BASE_HOST ?? env.SANDBOX_HOSTNAME ?? "",
            previewHostPrefix: env.PREVIEW_HOST_PREFIX,
            timing: getRuntimeConfig(env).preview,
          }),
          actorTelemetry,
          getQuotaPolicy(env),
          getRuntimeConfig(env),
          new CloudflareCodeIntelligenceRuntime(
            env,
            undefined,
            undefined,
            getRuntimeConfig(env),
            getQuotaPolicy(env).observation,
            createDevelopmentDbRecovery(db, env),
          ),
          createDevelopmentDbSnapshotService(db, env),
          undefined,
          createCheckpointSourceCapability(db, env),
        );
        const browser = new BrowserService(
          projects,
          ide,
          new CloudflareBrowserRuntime(
            env.BROWSER,
            getRuntimeConfig(env).browser,
            getQuotaPolicy(env).observation,
            actorTelemetry,
          ),
          createBrowserSessionCoordinator(
            env.PROJECT_COORDINATOR,
            getRuntimeConfig(env).coordinator,
          ),
          env.PREVIEW_BASE_HOST ?? env.SANDBOX_HOSTNAME ?? "",
          getQuotaPolicy(env).observation,
          createBrowserQuota(env.BROWSER_QUOTA, getRuntimeConfig(env)),
          getQuotaPolicy(env).browser,
          env.PREVIEW_HOST_PREFIX,
        );
        const runTool = createMcpToolRunner(scopes, actorTelemetry);
        const run: McpToolRunner = async (scope, action, options) => {
          const pending = runTool(scope, action, options);
          activeTools.add(pending);
          try {
            return await pending;
          } finally {
            activeTools.delete(pending);
          }
        };

        const handler = createMcpHandler(
          () => {
            const server = new McpServer(
              {
                name: "vibeeasy",
                title: "VibeEasy",
                version: "0.1.0",
              },
              {
                instructions: MCP_SERVER_INSTRUCTIONS,
              },
            );
            registerProjectsMcpTools(server, projects, actor, run);
            registerIdeMcpTools(server, ide, actor, run);
            registerBrowserMcpTools(server, browser, actor, run);
            return server;
          },
          { legacy: "stateless" },
        );

        const response = await handler.fetch(authorizedRequest);
        if (
          !response.body ||
          response.headers.get("content-type")?.split(";")[0] !==
            "text/event-stream"
        ) {
          return response;
        }
        // SDK legacy serving returns headers before tools finish. Preserve streaming,
        // and keep request-owned state alive until EOF, failure, or cancellation.
        const reader = response.body.getReader();
        const body = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const { done, value } = await reader.read();
              if (done) {
                await closeDatabase();
                controller.close();
              } else {
                controller.enqueue(value);
              }
            } catch (error) {
              await closeDatabase();
              controller.error(error);
            }
          },
          async cancel(reason) {
            try {
              await reader.cancel(reason);
            } finally {
              await closeDatabase();
            }
          },
        });
        streaming = true;
        return new Response(body, response);
      } finally {
        if (!streaming) await closeDatabase();
      }
    },
  );

  if (!env.AUTH) {
    return await protectedHandler(request);
  }

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url;
    if (urlStr === jwksUrl || (authBase && urlStr.startsWith(authBase))) {
      return env.AUTH!.fetch(input as RequestInfo, init);
    }
    return originalFetch(input, init);
  };
  try {
    return await protectedHandler(request);
  } finally {
    globalThis.fetch = originalFetch;
  }
}
