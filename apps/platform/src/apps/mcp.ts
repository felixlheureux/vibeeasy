import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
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
      inputSchema: z.object({ workspace_id: z.string() }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ workspace_id }) =>
      run("apps:read", () => apps.list(actor, workspace_id)),
  );

  server.registerTool(
    "apps.inspect",
    {
      description: "Inspect an app the actor can access.",
      inputSchema: z.object({ app_id: z.string() }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    ({ app_id }) => run("apps:read", () => apps.get(actor, app_id)),
  );

  server.registerTool(
    "apps.create",
    {
      description:
        "Create an app and its managed source repository. Reuse the same idempotency_key when retrying the same create intent.",
      inputSchema: z.object({
        workspace_id: z.string(),
        name: z.string(),
        idempotency_key: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    (input) => run("apps:write", () => apps.create(actor, input)),
  );

  return server;
}
