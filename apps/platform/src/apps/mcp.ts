import type { McpServer } from "@modelcontextprotocol/server";
import {
  AppResourceSchema,
  AppsListResultSchema,
  CreateAppInputSchema,
  InspectAppInputSchema,
  ListAppsInputSchema,
} from "@vibeeasy/protocol";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Actor, AppsService } from "./service.js";

export function registerAppsMcpTools(
  server: McpServer,
  apps: AppsService,
  actor: Actor,
  run: McpToolRunner,
) {
  server.registerTool(
    "apps.list",
    {
      description: "List apps in a workspace the actor belongs to.",
      inputSchema: ListAppsInputSchema,
      outputSchema: AppsListResultSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ workspace_id }) =>
      run(
        "apps:read",
        async () => {
          const list = await apps.list(actor, workspace_id);
          return { apps: list };
        },
        {
          summary: ({ apps }) =>
            apps.length === 0
              ? "No apps found."
              : `Found ${apps.length} app(s): ${apps.map((a) => `${a.name} (${a.id})`).join(", ")}`,
        },
      ),
  );

  server.registerTool(
    "apps.inspect",
    {
      description: "Inspect an app the actor can access.",
      inputSchema: InspectAppInputSchema,
      outputSchema: AppResourceSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ app_id }) =>
      run("apps:read", () => apps.get(actor, app_id), {
        summary: (app) => `App ${app.name} (${app.id})`,
      }),
  );

  server.registerTool(
    "apps.create",
    {
      description:
        "Create an app and its managed source repository. Reuse the same idempotency_key when retrying the same create intent.",
      inputSchema: CreateAppInputSchema,
      outputSchema: AppResourceSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    (input) =>
      run("apps:write", () => apps.create(actor, input), {
        summary: (app) => `Created app ${app.name} (${app.id})`,
      }),
  );

  return server;
}
