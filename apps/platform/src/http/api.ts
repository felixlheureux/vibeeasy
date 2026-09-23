import { agentScopes, newId } from "@vibeeasy/protocol";
import { Hono } from "hono";
import { createAppsHttp } from "../apps/http.js";
import { normalizeError, restError, VibeEasyError } from "../errors.js";
import { createIdeHttp } from "../ide/http.js";
import { HeadlessIdeService } from "../ide/service.js";
import { handleMcp } from "../mcp/server.js";
import { requestTelemetry } from "../observability.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { type AppBindings, withActor } from "./context.js";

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
    const normalized = normalizeError(error);
    const errorId = c.get("telemetry").capture(error);
    return restError(normalized, errorId);
  });

  api.notFound((c) => {
    const error = new VibeEasyError("request.not_found");
    return restError(error, c.get("telemetry").capture(error));
  });

  api.get("/health", (c) => c.json({ status: "ok" }));

  api.post("/mcp", (c) => handleMcp(c.req.raw, c.env, c.get("telemetry")));
  api.on(["GET", "DELETE"], "/mcp", (c) => c.text("Method Not Allowed", 405));

  api.get("/.well-known/oauth-protected-resource*", (c) => {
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
    return c.json({
      resource,
      authorization_servers: [authUrl],
      bearer_methods_supported: ["header"],
      scopes_supported: [...agentScopes],
    });
  });

  api.route("/v1/apps", createAppsHttp());
  api.route(
    "/v1/apps",
    createIdeHttp((c, action) =>
      withActor(c, (db, apps, actor) =>
        action(
          new HeadlessIdeService(
            db,
            apps,
            c.env,
            new CloudflareWorkspaceRuntime(c.env),
            c.get("telemetry"),
          ),
          actor,
        ),
      ),
    ),
  );

  return api;
}
