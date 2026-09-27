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
import { BrowserService } from "../browser/service.js";
import { getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { normalizeError, restError, VibeEasyError } from "../errors.js";
import { createGitHubClient } from "../github/client.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { createIdeHttp } from "../ide/http.js";
import { createPreviewUrlIssuer } from "../ide/preview-token.js";
import { HeadlessIdeService } from "../ide/service.js";
import { handleMcp } from "../mcp/server.js";
import { requestTelemetry } from "../observability.js";
import { createProjectsHttp } from "../projects/http.js";
import { CloudflareWorkspaceRuntime } from "../sandbox/ide-runtime.js";
import { createTemplatePublicationRuntime } from "../sandbox/template-publication.js";
import { TemplatePublicationService } from "../templates/publication.js";
import { type AppBindings, withActor } from "./context.js";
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
    const normalized = normalizeError(error);
    const errorId = c.get("telemetry").capture(error);
    return restError(normalized, errorId);
  });

  api.notFound((c) => {
    const error = new VibeEasyError("request.not_found");
    return restError(error, c.get("telemetry").capture(error));
  });

  api.get("/health", (c) => c.json({ status: "ok" }));

  api.post("/internal/templates/:key/versions/:version/publish", async (c) => {
    const expected = c.env.TEMPLATE_PUBLISH_TOKEN;
    const supplied = c.req
      .header("Authorization")
      ?.match(/^Bearer (\S+)$/)?.[1];
    if (
      !expected ||
      expected.length < 32 ||
      !supplied ||
      !constantTimeEqual(expected, supplied)
    ) {
      return c.text("Not Found", 404);
    }
    const sourceSha = c.req.header("X-Source-Sha") ?? "";
    const db = createDb(c.env);
    try {
      const github = createGitHubClient(c.env);
      const service = new TemplatePublicationService(
        db,
        createTemplatePublicationRuntime(c.env, (repository) =>
          github.getTemplateRepositoryIdentity(repository),
        ),
      );
      return c.json(
        await service.publish(
          c.req.param("key"),
          c.req.param("version"),
          sourceSha,
        ),
      );
    } finally {
      await db.$client.end();
    }
  });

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
      return c.json(
        {
          status: "unhealthy",
          service: "platform",
          error:
            error instanceof Error ? error.message : "database unavailable",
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
  api.route("/v1/projects", createProjectsHttp());
  api.route(
    "/v1/projects",
    createIdeHttp((c, action) =>
      withActor(c, (db, projects, actor) =>
        action(
          new HeadlessIdeService(
            db,
            projects,
            new CloudflareWorkspaceRuntime(c.env),
            createWorkspaceCoordinator(
              c.env.PROJECT_COORDINATOR,
              getRuntimeConfig(c.env).coordinator,
            ),
            createPreviewUrlIssuer({
              sandboxAccessSecret: c.env.SANDBOX_ACCESS_SECRET ?? "",
              previewBaseHost:
                c.env.PREVIEW_BASE_HOST ?? c.env.SANDBOX_HOSTNAME ?? "",
              timing: getRuntimeConfig(c.env).preview,
            }),
            c.get("telemetry"),
            getQuotaPolicy(c.env),
            getRuntimeConfig(c.env),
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
          new CloudflareWorkspaceRuntime(c.env),
          createWorkspaceCoordinator(
            c.env.PROJECT_COORDINATOR,
            getRuntimeConfig(c.env).coordinator,
          ),
          createPreviewUrlIssuer({
            sandboxAccessSecret: c.env.SANDBOX_ACCESS_SECRET ?? "",
            previewBaseHost,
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
            ),
            createBrowserSessionCoordinator(
              c.env.PROJECT_COORDINATOR,
              getRuntimeConfig(c.env).coordinator,
            ),
            previewBaseHost,
            getQuotaPolicy(c.env).observation,
          ),
          actor,
        );
      }),
    ),
  );

  return api;
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return difference === 0;
}
