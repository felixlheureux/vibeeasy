import { createDb, type Database } from "@vibeeasy/db";
import { newId } from "@vibeeasy/protocol";
import { type Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import { type Actor, AppError, AppsService } from "./apps/service.js";
import { createAuth } from "./auth/auth.js";
import type { Env } from "./env.js";
import { createGitHubClient } from "./github/client.js";
import { handleMcp } from "./mcp/server.js";
import { Sandbox } from "./sandbox/container.js";
import { SandboxProxyHandler } from "./sandbox/proxy.js";
import { getSandboxInstance } from "./sandbox/runtime.js";
import { SandboxService } from "./sandbox/service.js";
import { verifyAndExtractWorkspaceId } from "./sandbox/tokens.js";
import { WorkspaceManager } from "./sandbox/workspace.js";

export { Sandbox };

type AppContext = Context<{ Bindings: Env }>;
const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
  c.header("Request-Id", newId("request"));
  await next();
});

app.onError((error, c) => {
  const known = error instanceof AppError;
  if (!known) console.error("Control-plane request failed", error);
  const status = known ? error.status : 500;
  return c.json(
    {
      error: {
        type:
          status === 401 || status === 403
            ? "authentication_error"
            : status === 409
              ? "conflict_error"
              : status === 404
                ? "invalid_request_error"
                : "api_error",
        code: known ? error.code : "INTERNAL",
        message: known ? error.message : "An internal error occurred.",
        request_id: c.res.headers.get("Request-Id"),
      },
    },
    status as 500,
  );
});

async function withActor<T>(
  c: AppContext,
  action: (db: Database, service: AppsService, actor: Actor) => Promise<T>,
): Promise<T> {
  const db = createDb(c.env);
  try {
    const session = await createAuth(c.env, db).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session?.user?.id)
      throw new AppError(
        "AUTHENTICATION_REQUIRED",
        401,
        "Sign in is required.",
      );
    const github = {
      ensureRepository: (appId: string, name: string) =>
        createGitHubClient(c.env).ensureRepository(appId, name),
    };
    return await action(db, new AppsService(db, github), {
      userId: session.user.id,
    });
  } finally {
    await db.$client.end();
  }
}

app.get("/health", (c) => c.json({ status: "ok" }));

app.post("/mcp", (c) => handleMcp(c.req.raw, c.env));
app.on(["GET", "DELETE"], "/mcp", (c) => c.text("Method Not Allowed", 405));

async function authHandler(c: AppContext) {
  const db = createDb(c.env);
  try {
    return await createAuth(c.env, db).handler(c.req.raw);
  } finally {
    await db.$client.end();
  }
}

app.all("/api/auth/*", authHandler);
app.all("/.well-known/*", authHandler);

app.post("/v1/apps", async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    !("workspace_id" in body) ||
    typeof body.workspace_id !== "string" ||
    !("name" in body) ||
    typeof body.name !== "string"
  )
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      "workspace_id and name are required.",
    );
  const resource = await withActor(c, (_db, service, actor) =>
    service.create(actor, {
      workspace_id: body.workspace_id as string,
      name: body.name as string,
      idempotency_key: c.req.header("Idempotency-Key") ?? "",
    }),
  );
  return c.json(resource, 201);
});

app.get("/v1/apps", async (c) => {
  const workspaceId = c.req.query("workspace_id");
  if (!workspaceId)
    throw new AppError("VALIDATION_FAILED", 400, "workspace_id is required.");
  const resources = await withActor(c, (_db, service, actor) =>
    service.list(actor, workspaceId),
  );
  return c.json({
    object: "list",
    data: resources,
    has_more: false,
    url: "/v1/apps",
  });
});

app.get("/v1/apps/:appId", async (c) => {
  const resource = await withActor(c, (_db, service, actor) =>
    service.get(actor, c.req.param("appId")),
  );
  return c.json(resource);
});

function sandboxService(c: AppContext, db: Database, apps: AppsService) {
  return new SandboxService(db, apps, c.env);
}

app.get("/v1/apps/:appId/sandbox", async (c) => {
  const result = await withActor(c, (db, apps, actor) =>
    sandboxService(c, db, apps).state(actor, c.req.param("appId")),
  );
  return c.json(result);
});

app.post("/v1/apps/:appId/sandbox/ensure", async (c) => {
  if (!c.req.header("Idempotency-Key"))
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      "Idempotency-Key is required.",
    );
  const result = await withActor(c, (db, apps, actor) =>
    sandboxService(c, db, apps).ensure(
      actor,
      c.req.param("appId"),
      new URL(c.req.url).origin,
    ),
  );
  return c.json(result);
});

const proxy = new SandboxProxyHandler();

async function proxyPreview(c: AppContext, token: string, subpath: string) {
  const secret = c.env.SANDBOX_ACCESS_SECRET;
  if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");
  const appId = await verifyAndExtractWorkspaceId(token, secret);
  if (!appId) return c.text("Preview not found.", 404);
  const sandbox = getSandboxInstance(c.env, appId);
  const state = await new WorkspaceManager().inspect(sandbox);
  const response = await proxy.handleProxyRequest(
    sandbox,
    state,
    c.req.raw,
    subpath,
    state.dev_process_port ?? 5173,
  );
  const headers = new Headers(response.headers);
  headers.append(
    "Set-Cookie",
    `ve_sandbox_token=${token}; Path=/; SameSite=Lax; HttpOnly; Secure`,
  );
  return new Response(response.body, { status: response.status, headers });
}

app.all("/s/:token", (c) => c.redirect(`/s/${c.req.param("token")}/`, 302));
app.all("/s/:token/*", (c) => {
  const token = c.req.param("token");
  const url = new URL(c.req.url);
  return proxyPreview(
    c,
    token,
    `${url.pathname.slice(`/s/${token}`.length) || "/"}${url.search}`,
  );
});

// Vite's absolute asset and HMR paths use the signed preview cookie.
app.all("*", (c) => {
  const token = getCookie(c, "ve_sandbox_token");
  if (!token) return c.notFound();
  const url = new URL(c.req.url);
  return proxyPreview(c, token, url.pathname + url.search);
});

export default app;
