import {
  agentScopes,
  CONTROL_PLANE_CONTRACT_VERSION,
  newId,
} from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { CloudflareBrowserRuntime } from "../browser/cloudflare-runtime.js";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import { createBrowserHttp } from "../browser/http.js";
import { createBrowserQuota } from "../browser/quota.js";
import { BrowserService } from "../browser/service.js";
import { getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { enrichError, restError, VibeEasyError } from "../errors.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { createIdeHttp } from "../ide/http.js";
import { createPreviewUrlIssuer } from "../ide/preview-token.js";
import { HeadlessIdeService } from "../ide/service.js";
import { handleMcp } from "../mcp/server.js";
import { requestTelemetry } from "../observability.js";
import { createProjectsHttp } from "../projects/http.js";
import { CloudflareCodeIntelligenceRuntime } from "../sandbox/code-intelligence.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "../sandbox/development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "../sandbox/development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { type AppBindings, withActor } from "./context.js";
import { createControlPanelIdentity } from "./control-panel-identity.js";
import { createSessionFacade } from "./session-facade.js";

export function createApiApp() {
  const api = new Hono<AppBindings>();

  api.use("*", async (c, next) => {
    const started = Date.now();
    const requestId = newId("request");
    const suppliedOperationId = c.req.header("Operation-Id");
    const operationId =
      suppliedOperationId &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(suppliedOperationId)
        ? suppliedOperationId
        : crypto.randomUUID();

    c.set("telemetry", requestTelemetry(c.env, requestId, operationId));
    await next();
    c.header("Request-Id", requestId);
    c.header("Operation-Id", operationId);
    c.get("telemetry").info("request.completed", {
      duration_ms: Date.now() - started,
      outcome: c.res.status >= 500 ? "failed" : "succeeded",
    });
  });

  api.onError((error, c) => {
    const errorId = c.get("telemetry").capture(error);
    return restError(error, errorId);
  });

  api.notFound((c) => {
    const error = new VibeEasyError("request.not_found");
    return restError(error, c.get("telemetry").capture(error));
  });

  api.get("/health", (c) => c.json({ status: "ok" }));

  api.get("/ready", async (c) => {
    const db = createDb(c.env);
    try {
      await db.execute(sql`SELECT 1`);
      return c.json({
        status: "ready",
        service: "platform",
        environment: c.env.VIBEEASY_ENVIRONMENT || "local",
        release: c.env.VIBEEASY_RELEASE || "local",
        contract_version: CONTROL_PLANE_CONTRACT_VERSION,
      });
    } catch (error) {
      c.get("telemetry").capture(
        enrichError(error, { provider: "postgresql", phase: "readiness" }),
      );
      return c.json(
        {
          status: "unhealthy",
          service: "platform",
          error: "database unavailable",
        },
        503,
      );
    } finally {
      await db.$client.end();
    }
  });

  api.post("/mcp", (c) => handleMcp(c.req.raw, c.env, c.get("telemetry")));
  api.on(["GET", "DELETE"], "/mcp", (c) => c.text("Method Not Allowed", 405));

  api.on(["GET", "HEAD"], "/.well-known/oauth-protected-resource*", (c) => {
    const resource =
      (c.env as { MCP_RESOURCE_URL?: string }).MCP_RESOURCE_URL ??
      new URL("/mcp", c.req.url).toString();
    const authUrl =
      (c.env as { AUTH_ISSUER_URL?: string }).AUTH_ISSUER_URL ??
      new URL(
        "/api/auth",
        (c.env as { BETTER_AUTH_URL?: string }).BETTER_AUTH_URL ??
          "http://localhost:8788",
      ).toString();
    const metadata = {
      resource,
      authorization_servers: [authUrl],
      bearer_methods_supported: ["header"],
      scopes_supported: [...agentScopes],
    };
    if (c.req.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=15, stale-while-revalidate=15",
        },
      });
    }
    return c.json(metadata, 200, {
      "Cache-Control": "public, max-age=15, stale-while-revalidate=15",
    });
  });

  api.route("/session", createSessionFacade());
  api.route("/v1/control-panel", createControlPanelIdentity());
  api.route("/v1/projects", createProjectsHttp());
  api.route(
    "/v1/projects",
    createIdeHttp((c, action) =>
      withActor(c, (db, projects, actor) =>
        action(
          new HeadlessIdeService(
            db,
            projects,
            new CloudflareWorkspaceRuntime(
              c.env,
              undefined,
              undefined,
              undefined,
              createDevelopmentDbRecovery(db, c.env),
            ),
            createWorkspaceCoordinator(
              c.env.PROJECT_COORDINATOR,
              getRuntimeConfig(c.env).coordinator,
            ),
            createPreviewUrlIssuer({
              sandboxAccessSecret: c.env.SANDBOX_ACCESS_SECRET ?? "",
              previewBaseHost:
                c.env.PREVIEW_BASE_HOST ?? c.env.SANDBOX_HOSTNAME ?? "",
              previewHostPrefix: c.env.PREVIEW_HOST_PREFIX,
              timing: getRuntimeConfig(c.env).preview,
            }),
            c.get("telemetry"),
            getQuotaPolicy(c.env),
            getRuntimeConfig(c.env),
            new CloudflareCodeIntelligenceRuntime(
              c.env,
              undefined,
              undefined,
              getRuntimeConfig(c.env),
              getQuotaPolicy(c.env).observation,
              createDevelopmentDbRecovery(db, c.env),
            ),
            createDevelopmentDbSnapshotService(db, c.env),
            undefined,
            createCheckpointSourceCapability(db, c.env),
          ),
          actor,
        ),
      ),
    ),
  );
  api.route(
    "/v1/projects",
    createBrowserHttp((c, action) =>
      withActor(c, (db, projects, actor) => {
        const previewBaseHost =
          c.env.PREVIEW_BASE_HOST ?? c.env.SANDBOX_HOSTNAME ?? "";
        const ide = new HeadlessIdeService(
          db,
          projects,
          new CloudflareWorkspaceRuntime(
            c.env,
            undefined,
            undefined,
            undefined,
            createDevelopmentDbRecovery(db, c.env),
          ),
          createWorkspaceCoordinator(
            c.env.PROJECT_COORDINATOR,
            getRuntimeConfig(c.env).coordinator,
          ),
          createPreviewUrlIssuer({
            sandboxAccessSecret: c.env.SANDBOX_ACCESS_SECRET ?? "",
            previewBaseHost,
            previewHostPrefix: c.env.PREVIEW_HOST_PREFIX,
            timing: getRuntimeConfig(c.env).preview,
          }),
          c.get("telemetry"),
          getQuotaPolicy(c.env),
          getRuntimeConfig(c.env),
        );
        return action(
          new BrowserService(
            projects,
            ide,
            new CloudflareBrowserRuntime(
              c.env.BROWSER,
              getRuntimeConfig(c.env).browser,
              getQuotaPolicy(c.env).observation,
              c.get("telemetry"),
            ),
            createBrowserSessionCoordinator(
              c.env.PROJECT_COORDINATOR,
              getRuntimeConfig(c.env).coordinator,
            ),
            previewBaseHost,
            getQuotaPolicy(c.env).observation,
            createBrowserQuota(c.env.BROWSER_QUOTA, getRuntimeConfig(c.env)),
            getQuotaPolicy(c.env).browser,
            c.env.PREVIEW_HOST_PREFIX,
          ),
          actor,
        );
      }),
    ),
  );

  return api;
}
