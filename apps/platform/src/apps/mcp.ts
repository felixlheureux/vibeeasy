import type { McpServer } from "@modelcontextprotocol/server";
import {
  AppResourceSchema,
  AppsListResultSchema,
  CreateAppInputSchema,
  InspectAppInputSchema,
  ListAppsInputSchema,
} from "@vibeeasy/protocol";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { AppsService } from "./service.js";

export function registerAppsMcpTools(
  server: McpServer,
  apps: AppsService,
  actor: Principal,
  run: McpToolRunner,
) {
  registerVibeEasyTool(
    server,
    run,
    {
      name: "apps.list",
      description: "List apps in a workspace the actor belongs to.",
      scope: "apps:read",
      inputSchema: ListAppsInputSchema,
      outputSchema: AppsListResultSchema,
      consequence: "READ",
      retry: "safe",
      bounded: true,
    },
    async ({ workspace_id }) => {
      const list = await apps.list(actor, workspace_id);
      return { apps: list };
    },
    {
      summary: ({ apps: appList }) =>
        appList.length === 0
          ? "No apps found."
          : `Found ${appList.length} app(s): ${appList.map((a) => `${a.name} (${a.id})`).join(", ")}`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "apps.inspect",
      description: "Inspect an app the actor can access.",
      scope: "apps:read",
      inputSchema: InspectAppInputSchema,
      outputSchema: AppResourceSchema,
      consequence: "READ",
      retry: "safe",
      bounded: false,
    },
    ({ app_id }) => apps.get(actor, app_id),
    {
      summary: (app) => `App ${app.name} (${app.id})`,
    },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "apps.create",
      description:
        "Create an app and its managed source repository. Reuse the same idempotency_key when retrying the same create intent.",
      scope: "apps:write",
      inputSchema: CreateAppInputSchema,
      outputSchema: AppResourceSchema,
      consequence: "DURABLE_DEVELOPMENT_WRITE",
      retry: "durable_intent",
      bounded: false,
    },
    (input) => apps.create(actor, input),
    {
      summary: (app) => `Created app ${app.name} (${app.id})`,
    },
  );

  return server;
}
