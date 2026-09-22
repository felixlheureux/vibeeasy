import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createDb } from "@vibeeasy/db";
import { createInsufficientScopeError } from "better-auth/oauth2";
import * as z from "zod";
import { type Actor, AppsService } from "../apps/service.js";
import { createAuth } from "../auth/auth.js";
import type { Env } from "../env.js";
import { mcpToolError, normalizeError, VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import { HeadlessIdeService } from "../ide/service.js";
import type { Telemetry } from "../observability.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";

function toolResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}

function registerTools(
  server: McpServer,
  apps: AppsService,
  ide: HeadlessIdeService,
  actor: Actor,
  scopes: ReadonlySet<string>,
  telemetry: Telemetry,
) {
  const run = async <T>(scope: string, action: () => Promise<T>) => {
    if (!scopes.has(scope)) throw createInsufficientScopeError([scope]);
    try {
      return toolResult(await action());
    } catch (error) {
      const normalized = normalizeError(error);
      return mcpToolError(normalized, telemetry.capture(error));
    }
  };

  server.registerTool(
    "apps.list",
    {
      description: "List apps in a workspace the actor belongs to.",
      inputSchema: z.object({ workspace_id: z.string() }),
    },
    ({ workspace_id }) =>
      run("apps:read", () => apps.list(actor, workspace_id)),
  );

  server.registerTool(
    "apps.inspect",
    {
      description: "Inspect an app the actor can access.",
      inputSchema: z.object({ app_id: z.string() }),
    },
    ({ app_id }) => run("apps:read", () => apps.get(actor, app_id)),
  );

  server.registerTool(
    "apps.create",
    {
      description: "Create an app and its managed source repository.",
      inputSchema: z.object({
        workspace_id: z.string(),
        name: z.string(),
        idempotency_key: z.string(),
      }),
    },
    (input) => run("apps:write", () => apps.create(actor, input)),
  );

  server.registerTool(
    "workspace.status",
    {
      description: "Inspect the development workspace for an app.",
      inputSchema: z.object({ app_id: z.string() }),
    },
    ({ app_id }) => run("workspace:read", () => ide.state(actor, app_id)),
  );

  server.registerTool(
    "workspace.read",
    {
      description: "Read a UTF-8 file from the app's development checkout.",
      inputSchema: z.object({ app_id: z.string(), path: z.string() }),
    },
    ({ app_id, path }) =>
      run("workspace:read", async () => ({
        path,
        content: new TextDecoder().decode(
          await ide.readFile(actor, app_id, path),
        ),
      })),
  );

  return server;
}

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
        const github = {
          ensureRepository: (appId: string, name: string) =>
            createGitHubClient(env).ensureRepository(appId, name),
        };
        const apps = new AppsService(db, github);
        const actorTelemetry = telemetry.child({ actor_id: actor.userId });
        const ide = new HeadlessIdeService(
          db,
          apps,
          env,
          new CloudflareWorkspaceRuntime(env),
          actorTelemetry,
        );
        const handler = createMcpHandler(
          () =>
            registerTools(
              new McpServer({ name: "vibeeasy", version: "0.1.0" }),
              apps,
              ide,
              actor,
              scopes,
              actorTelemetry,
            ),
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
