import { createMcpProtectedRequestHandler } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createDb } from "@vibeeasy/db";
import { agentScopes } from "@vibeeasy/protocol";
import { registerAppsMcpTools } from "../apps/mcp.js";
import { AppsService } from "../apps/service.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import { registerIdeMcpTools } from "../ide/mcp.js";
import { HeadlessIdeService } from "../ide/service.js";
import type { Telemetry } from "../observability.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { createMcpToolRunner } from "./runner.js";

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

  const authService = (
    env as { AUTH?: { fetch: (req: Request) => Promise<Response> } }
  ).AUTH;

  const jwksFetch = authService
    ? async () => {
        const res = await authService.fetch(
          new Request(jwksUrl, { headers: { Accept: "application/json" } }),
        );
        if (!res.ok) {
          throw new Error(
            `Jwks service binding failed: ${res.status} ${res.statusText}`,
          );
        }
        return await res.json();
      }
    : jwksUrl;

  const protectedHandler = createMcpProtectedRequestHandler(
    {
      issuer,
      audience,
      jwksUrl: jwksFetch as unknown as string,
      challengeScopes: [...agentScopes],
    },
    async (authorizedRequest, claims) => {
      if (!claims.sub) throw new VibeEasyError("auth.required");

      const actor = { userId: claims.sub };
      const scopes = new Set(
        typeof claims.scope === "string" ? claims.scope.split(" ") : [],
      );
      const actorTelemetry = telemetry.child({ actor_id: actor.userId });
      const db = createDb(env);
      try {
        const github = {
          ensureRepository: (appId: string, name: string) =>
            createGitHubClient(env).ensureRepository(appId, name),
        };
        const apps = new AppsService(db, github);
        const ide = new HeadlessIdeService(
          db,
          apps,
          env,
          new CloudflareWorkspaceRuntime(env),
          actorTelemetry,
        );
        const run = createMcpToolRunner(scopes, actorTelemetry);

        const handler = createMcpHandler(
          () => {
            const server = new McpServer({
              name: "vibeeasy",
              version: "0.1.0",
            });
            registerAppsMcpTools(server, apps, actor, run);
            registerIdeMcpTools(server, ide, actor, run);
            return server;
          },
          { legacy: "reject" },
        );

        return await handler.fetch(authorizedRequest);
      } finally {
        await db.$client.end();
      }
    },
  );

  return await protectedHandler(request);
}
