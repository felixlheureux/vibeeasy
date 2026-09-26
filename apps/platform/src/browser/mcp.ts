import type { McpServer } from "@modelcontextprotocol/server";
import {
  BrowserCloseInputSchema,
  BrowserCloseResultSchema,
  BrowserOpenInputSchema,
  BrowserOpenResultSchema,
} from "@vibeeasy/protocol";
import { registerVibeEasyTool } from "../mcp/registry.js";
import type { McpToolRunner } from "../mcp/runner.js";
import type { Principal } from "../principal.js";
import type { BrowserService } from "./service.js";

export function registerBrowserMcpTools(
  server: McpServer,
  browser: BrowserService,
  actor: Principal,
  run: McpToolRunner,
) {
  registerVibeEasyTool(
    server,
    run,
    {
      name: "browser.open",
      description:
        "Open or reuse the project's browser at its live preview. Safe to retry.",
      scope: "workspace:write",
      inputSchema: BrowserOpenInputSchema,
      outputSchema: BrowserOpenResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: true,
      annotations: { openWorldHint: false },
    },
    ({ project_id }) => browser.open(actor, project_id),
    { summary: () => "Browser ready." },
  );

  registerVibeEasyTool(
    server,
    run,
    {
      name: "browser.close",
      description: "Close the project's browser session. Safe to retry.",
      scope: "workspace:write",
      inputSchema: BrowserCloseInputSchema,
      outputSchema: BrowserCloseResultSchema,
      consequence: "DEVELOPMENT_WRITE",
      retry: "safe",
      bounded: true,
      annotations: { destructiveHint: true, openWorldHint: false },
    },
    ({ project_id }) => browser.close(actor, project_id),
    { summary: () => "Browser closed." },
  );
}
