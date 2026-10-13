import { CONTROL_PLANE_CONTRACT_VERSION, newId } from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { CloudflareBrowserRuntime } from "../browser/cloudflare-runtime.js";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import { createBrowserHttp } from "../browser/http.js";
import { createBrowserQuota } from "../browser/quota.js";
import { BrowserService } from "../browser/service.js";
import { createDatabaseScope } from "../database-scope.js";
import { createDeploymentsHttp } from "../deployments/http.js";
import { getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { enrichError, restError, VibeEasyError } from "../errors.js";
import { createIdeHttp } from "../ide/http.js";
import { createPreviewAccessVerifier } from "../ide/preview-token.js";
import { handleMcp } from "../mcp/resource-server.js";
import { requestTelemetry } from "../observability.js";
import { createProjectsHttp } from "../projects/http.js";
import { createScopedProjects } from "../projects/scoped-service.js";
import { createHeadlessIdeService } from "../sandbox/ide-service.js";
import { type AppBindings, withActorIdentity } from "./context.js";
import { createControlPanelAccount } from "./control-panel-account.js";
import { createControlPanelIdentity } from "./control-panel-identity.js";
import { createControlPanelProjectCreation } from "./control-panel-project-creation.js";
import { createControlPanelSourceArchive } from "./control-panel-source-archive.js";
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

    let lifetime: Pick<ExecutionContext, "waitUntil"> | undefined;
    try {
      lifetime = c.executionCtx;
    } catch {
      /* Node request harness. */
    }
    c.set(
      "telemetry",
      requestTelemetry(c.env, requestId, operationId, undefined, lifetime),
    );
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

  api.all("/mcp", (c) =>
    handleMcp(
      c.req.raw,
      c.env,
      c.get("telemetry"),
      c.executionCtx as ExecutionContext,
    ),
  );
  api.all("/.well-known/oauth-protected-resource*", (c) =>
    handleMcp(
      c.req.raw,
      c.env,
      c.get("telemetry"),
      c.executionCtx as ExecutionContext,
    ),
  );

  api.route("/session", createSessionFacade());
  api.route("/v1/control-panel", createControlPanelIdentity());
  api.route("/v1/control-panel", createControlPanelAccount());
  api.route("/v1/control-panel", createControlPanelProjectCreation());
  api.route("/v1/control-panel", createControlPanelSourceArchive());
  api.route("/v1/projects", createProjectsHttp());
  api.route("/v1/projects", createDeploymentsHttp());
  api.route(
    "/v1/projects",
    createIdeHttp((c, action) =>
      withActorIdentity(c, (actor) =>
        action(
          createHeadlessIdeService(
            c.env,
            createDatabaseScope(c.env),
            c.get("telemetry"),
            c.req.raw.signal,
            (pending) => c.executionCtx.waitUntil(pending),
          ),
          actor,
        ),
      ),
    ),
  );
  api.route(
    "/v1/projects",
    createBrowserHttp((c, action) =>
      withActorIdentity(c, (actor) => {
        const withDatabase = createDatabaseScope(c.env);
        const projects = createScopedProjects(
          withDatabase,
          getQuotaPolicy(c.env).projects,
        );
        const previewBaseHost = c.env.PREVIEW_BASE_HOST ?? "";
        const ide = createHeadlessIdeService(
          c.env,
          withDatabase,
          c.get("telemetry"),
          c.req.raw.signal,
          (pending) => c.executionCtx.waitUntil(pending),
        );
        return action(
          new BrowserService(
            projects,
            ide,
            new CloudflareBrowserRuntime(
              c.env.BROWSER,
              getRuntimeConfig(c.env).browser,
              getQuotaPolicy(c.env).observation,
              createPreviewAccessVerifier(c.env.SANDBOX_ACCESS_SECRET),
              c.get("telemetry"),
            ),
            createBrowserSessionCoordinator(
              c.env.PROJECT_COORDINATOR,
              getRuntimeConfig(c.env).coordinator,
              c.req.raw.signal,
              (pending) => c.executionCtx.waitUntil(pending),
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
