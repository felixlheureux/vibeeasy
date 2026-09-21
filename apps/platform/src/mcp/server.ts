import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createDb } from "@vibeeasy/db";
import { createInsufficientScopeError } from "better-auth/oauth2";
import * as z from "zod";
import { type Actor, AppError, AppsService } from "../apps/service.js";
import { createAuth } from "../auth/auth.js";
import type { Env } from "../env.js";
import { createGitHubClient } from "../github/client.js";
import { SandboxService } from "../sandbox/service.js";

function toolResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}

function safeToolError(error: unknown) {
  if (error instanceof AppError)
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ code: error.code, message: error.message }),
        },
      ],
      isError: true,
    };
  console.error("MCP tool failed", error);
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          code: "INTERNAL",
          message: "An internal error occurred.",
        }),
      },
    ],
    isError: true,
  };
}

function registerTools(
  server: McpServer,
  apps: AppsService,
  sandbox: SandboxService,
  actor: Actor,
  scopes: ReadonlySet<string>,
) {
  const run = async <T>(scope: string, action: () => Promise<T>) => {
    if (!scopes.has(scope)) throw createInsufficientScopeError([scope]);
    try {
      return toolResult(await action());
    } catch (error) {
      return safeToolError(error);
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
      description: "Inspect the development Sandbox for an app.",
      inputSchema: z.object({ app_id: z.string() }),
    },
    ({ app_id }) => run("workspace:read", () => sandbox.state(actor, app_id)),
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
          await sandbox.readFile(actor, app_id, path),
        ),
      })),
  );

  return server;
}

export async function handleMcp(request: Request, env: Env): Promise<Response> {
  const db = createDb(env);
  try {
    const auth = createAuth(env, db);
    const resource = new URL("/mcp", env.BETTER_AUTH_URL).toString();
    const protectedHandler = requireMcpAuth(
      auth,
      async (authorizedRequest, claims) => {
        if (!claims.sub)
          throw new AppError(
            "AUTHENTICATION_REQUIRED",
            401,
            "Sign in is required.",
          );
        const actor = { userId: claims.sub };
        const scopes = new Set(
          typeof claims.scope === "string" ? claims.scope.split(" ") : [],
        );
        const github = {
          ensureRepository: (appId: string, name: string) =>
            createGitHubClient(env).ensureRepository(appId, name),
        };
        const apps = new AppsService(db, github);
        const sandbox = new SandboxService(db, apps, env);
        const handler = createMcpHandler(
          () =>
            registerTools(
              new McpServer({ name: "vibeeasy", version: "0.1.0" }),
              apps,
              sandbox,
              actor,
              scopes,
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
