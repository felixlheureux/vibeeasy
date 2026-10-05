import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createDb } from "@vibeeasy/db";
import { CloudflareBrowserRuntime } from "../browser/cloudflare-runtime.js";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import { registerBrowserMcpTools } from "../browser/mcp.js";
import { createBrowserQuota } from "../browser/quota.js";
import { BrowserService } from "../browser/service.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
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

export async function handleAuthorizedMcp(
  request: Request,
  env: Env,
  telemetry: Telemetry,
  actor: Principal,
  scopes: ReadonlySet<string>,
): Promise<Response> {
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
    const projects = new ProjectsService(db, getQuotaPolicy(env).projects);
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
        previewBaseHost: env.PREVIEW_BASE_HOST ?? env.SANDBOX_HOSTNAME ?? "",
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

    const response = await handler.fetch(request);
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
}
