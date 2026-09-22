import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createDb } from "@vibeeasy/db";
import { registerAppsMcpTools } from "../apps/mcp.js";
import { AppsService } from "../apps/service.js";
import { createAuth } from "../auth/auth.js";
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
  const db = createDb(env);
  try {
    const auth = createAuth(env, db);
    const resource = new URL("/mcp", env.BETTER_AUTH_URL).toString();
    const protectedHandler = requireMcpAuth(
      auth,
      async (authorizedRequest, claims) => {
        if (!claims.sub) throw new VibeEasyError("auth.required");

        const actor = { userId: claims.sub };
        const scopes = new Set(
          typeof claims.scope === "string" ? claims.scope.split(" ") : [],
        );
        const actorTelemetry = telemetry.child({ actor_id: actor.userId });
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

        return handler.fetch(authorizedRequest);
      },
      { resource },
    );

    return await protectedHandler(request);
  } finally {
    await db.$client.end();
  }
}
