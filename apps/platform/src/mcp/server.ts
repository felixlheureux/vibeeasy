import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { CloudflareBrowserRuntime } from "../browser/cloudflare-runtime.js";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import { registerBrowserMcpTools } from "../browser/mcp.js";
import { createBrowserQuota } from "../browser/quota.js";
import { BrowserService } from "../browser/service.js";
import { createDatabaseScope } from "../database-scope.js";
import { registerDeploymentsMcpTools } from "../deployments/mcp.js";
import { createScopedDeploymentService } from "../deployments/scoped-service.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { registerIdeMcpTools } from "../ide/mcp.js";
import { createPreviewAccessVerifier } from "../ide/preview-token.js";
import type { Telemetry } from "../observability.js";
import type { Principal } from "../principal.js";
import { registerProjectsMcpTools } from "../projects/mcp.js";
import { createScopedProjects } from "../projects/scoped-service.js";
import { createHeadlessIdeService } from "../sandbox/ide-service.js";
import { MCP_SERVER_INSTRUCTIONS } from "./instructions.js";
import { createMcpToolRunner, type McpToolRunner } from "./runner.js";

export async function handleAuthorizedMcp(
  request: Request,
  env: Env,
  telemetry: Telemetry,
  actor: Principal,
  scopes: ReadonlySet<string>,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
): Promise<Response> {
  const actorTelemetry = telemetry.child({
    actor_id: String(actor.userId),
  });
  const withDatabase = createDatabaseScope(env);
  const activeTools = new Set<Promise<unknown>>();
  let cleanup: Promise<void> | undefined;
  const settleTools = () =>
    (cleanup ??= (async () => {
      // Disconnect is not rollback: let already-started actions settle and close their owned DB scopes.
      await Promise.allSettled([...activeTools]);
    })());
  let streaming = false;
  try {
    const projects = createScopedProjects(
      withDatabase,
      getQuotaPolicy(env).projects,
    );
    const ide = createHeadlessIdeService(
      env,
      withDatabase,
      actorTelemetry,
      request.signal,
      retainAdmissionCleanup,
    );
    const browser = new BrowserService(
      projects,
      ide,
      new CloudflareBrowserRuntime(
        env.BROWSER,
        getRuntimeConfig(env).browser,
        getQuotaPolicy(env).observation,
        createPreviewAccessVerifier(env.SANDBOX_ACCESS_SECRET),
        actorTelemetry,
      ),
      createBrowserSessionCoordinator(
        env.PROJECT_COORDINATOR,
        getRuntimeConfig(env).coordinator,
        request.signal,
        retainAdmissionCleanup,
      ),
      env.PREVIEW_BASE_HOST ?? "",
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
        registerDeploymentsMcpTools(
          server,
          createScopedDeploymentService(
            withDatabase,
            env.VIBEEASY_APPS_DOMAIN,
            env,
          ),
          actor,
          run,
        );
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
            await settleTools();
            controller.close();
          } else {
            controller.enqueue(value);
          }
        } catch (error) {
          await settleTools();
          controller.error(error);
        }
      },
      async cancel(reason) {
        try {
          await reader.cancel(reason);
        } finally {
          await settleTools();
        }
      },
    });
    streaming = true;
    return new Response(body, response);
  } finally {
    if (!streaming) await settleTools();
  }
}
