import { createDb } from "@vibeeasy/db";
import { newId } from "@vibeeasy/protocol";
import { Hono } from "hono";
import { createAppsHttp } from "../apps/http.js";
import { createAuth } from "../auth/auth.js";
import { createAuthPages } from "../auth/pages.js";
import { normalizeError, restError, VibeEasyError } from "../errors.js";
import { createIdeHttp } from "../ide/http.js";
import { HeadlessIdeService } from "../ide/service.js";
import { handleMcp } from "../mcp/server.js";
import { requestTelemetry } from "../observability.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { type AppBindings, type AppContext, withActor } from "./context.js";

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

  api.all("/api/auth/*", authHandler);
  api.all("/.well-known/*", authHandler);
  api.route("/", createAuthPages());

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

async function authHandler(c: AppContext) {
  const db = createDb(c.env);
  try {
    return await createAuth(c.env, db).handler(c.req.raw);
  } finally {
    await db.$client.end();
  }
}
