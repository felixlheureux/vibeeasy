import { createDb, type Database } from "@vibeeasy/db";
import { newId } from "@vibeeasy/protocol";
import { type Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import { type Actor, AppsService } from "./apps/service.js";
import { createAuth } from "./auth/auth.js";
import type { Env } from "./env.js";
import { normalizeError, restError, VibeEasyError } from "./errors.js";
import { createGitHubClient } from "./github/client.js";
import { verifyAndExtractWorkspaceId } from "./ide/preview-token.js";
import { HeadlessIdeService } from "./ide/service.js";
import { handleMcp } from "./mcp/server.js";
import { requestTelemetry, type Telemetry } from "./observability.js";
import { Sandbox } from "./sandbox/container.js";
import { AppCoordinator } from "./sandbox/coordinator.js";
import { CloudflareWorkspaceRuntime } from "./sandbox/ide-runtime.js";
import { SandboxProxyHandler } from "./sandbox/proxy.js";
import { getSandboxInstance } from "./sandbox/runtime.js";
import { WorkspaceManager } from "./sandbox/workspace.js";

export { AppCoordinator, Sandbox };

type AppBindings = { Bindings: Env; Variables: { telemetry: Telemetry } };
type AppContext = Context<AppBindings>;
const MAX_FILE_BYTES = 1024 * 1024;

function validationFailed(): never {
  throw new VibeEasyError("request.validation_failed");
}

function filePath(c: AppContext): string {
  return c.req.query("path")?.trim() || validationFailed();
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  const length = request.headers.get("Content-Length");
  if (length && Number(length) > MAX_FILE_BYTES) validationFailed();
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES) validationFailed();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

// ---------- Platform API app ----------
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

async function withActor<T>(
  c: AppContext,
  action: (db: Database, service: AppsService, actor: Actor) => Promise<T>,
): Promise<T> {
  const db = createDb(c.env);
  try {
    const session = await createAuth(c.env, db).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session?.user?.id) throw new VibeEasyError("auth.required");
    const github = {
      ensureRepository: (appId: string, name: string) =>
        createGitHubClient(c.env).ensureRepository(appId, name),
    };
    const actor = { userId: session.user.id };
    c.set("telemetry", c.get("telemetry").child({ actor_id: actor.userId }));
    return await action(db, new AppsService(db, github), {
      userId: session.user.id,
    });
  } finally {
    await db.$client.end();
  }
}

api.get("/health", (c) => c.json({ status: "ok" }));

api.post("/mcp", (c) => handleMcp(c.req.raw, c.env, c.get("telemetry")));
api.on(["GET", "DELETE"], "/mcp", (c) => c.text("Method Not Allowed", 405));

async function authHandler(c: AppContext) {
  const db = createDb(c.env);
  try {
    return await createAuth(c.env, db).handler(c.req.raw);
  } finally {
    await db.$client.end();
  }
}

api.all("/api/auth/*", authHandler);
api.all("/.well-known/*", authHandler);

api.post("/v1/apps", async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    !("workspace_id" in body) ||
    typeof body.workspace_id !== "string" ||
    !("name" in body) ||
    typeof body.name !== "string"
  )
    throw new VibeEasyError("request.validation_failed");
  const resource = await withActor(c, (_db, service, actor) =>
    service.create(actor, {
      workspace_id: body.workspace_id as string,
      name: body.name as string,
      idempotency_key: c.req.header("Idempotency-Key") ?? "",
    }),
  );
  return c.json(resource, 201);
});

api.get("/v1/apps", async (c) => {
  const workspaceId = c.req.query("workspace_id");
  if (!workspaceId) throw new VibeEasyError("request.validation_failed");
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

api.get("/v1/apps/:appId", async (c) => {
  const resource = await withActor(c, (_db, service, actor) =>
    service.get(actor, c.req.param("appId")),
  );
  return c.json(resource);
});

function ideService(c: AppContext, db: Database, apps: AppsService) {
  return new HeadlessIdeService(
    db,
    apps,
    c.env,
    new CloudflareWorkspaceRuntime(c.env),
    c.get("telemetry"),
  );
}

api.get("/v1/apps/:appId/workspace", async (c) => {
  const result = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).state(actor, c.req.param("appId")),
  );
  return c.json(result);
});

api.post("/v1/apps/:appId/workspace/ensure", async (c) => {
  if (!c.req.header("Idempotency-Key"))
    throw new VibeEasyError("request.validation_failed");
  const result = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).ensure(actor, c.req.param("appId")),
  );
  return c.json(result);
});

api.post("/v1/apps/:appId/workspace/exec", async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("argv" in body) ||
    !Array.isArray(body.argv) ||
    body.argv.length === 0 ||
    body.argv.some((arg) => typeof arg !== "string") ||
    "cwd" in body
  )
    validationFailed();
  const argv = body.argv as [string, ...string[]];
  const result = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).exec(actor, c.req.param("appId"), argv),
  );
  return c.json(result);
});

api.post("/v1/apps/:appId/workspace/checkpoint", async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    ("message" in body &&
      (typeof body.message !== "string" || body.message.length > 500))
  )
    validationFailed();
  await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).checkpoint(
      actor,
      c.req.param("appId"),
      "message" in body ? (body.message as string) : undefined,
    ),
  );
  return c.json({ checkpointed: true });
});

api.get("/v1/apps/:appId/workspace/files", async (c) => {
  const bytes = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).readFile(actor, c.req.param("appId"), filePath(c)),
  );
  if (bytes.byteLength > MAX_FILE_BYTES) validationFailed();
  return new Response(new Uint8Array(bytes).buffer, {
    headers: { "Content-Type": "application/octet-stream" },
  });
});

api.put("/v1/apps/:appId/workspace/files", async (c) => {
  const path = filePath(c);
  const bytes = await boundedBody(c.req.raw);
  await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).writeFile(actor, c.req.param("appId"), path, bytes),
  );
  return c.body(null, 204);
});

api.get("/v1/apps/:appId/workspace/files/list", async (c) => {
  const files = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).listFiles(
      actor,
      c.req.param("appId"),
      c.req.query("path"),
    ),
  );
  return c.json({ files });
});

api.get("/v1/apps/:appId/workspace/logs", async (c) => {
  const { process_id: _processId, ...logs } = await withActor(
    c,
    (db, apps, actor) =>
      ideService(c, db, apps).logs(actor, c.req.param("appId")),
  );
  return c.json(logs);
});

api.get("/v1/apps/:appId/workspace/processes", async (c) => {
  const processes = await withActor(c, (db, apps, actor) =>
    ideService(c, db, apps).processes(actor, c.req.param("appId")),
  );
  return c.json({
    processes: processes.map(({ state, command, cwd }) => ({
      state,
      command,
      cwd,
    })),
  });
});

// ---------- Sandbox preview app ----------
const preview = new Hono<AppBindings>();
preview.use("*", async (c, next) => {
  c.set("telemetry", requestTelemetry(c.env));
  await next();
});
const proxy = new SandboxProxyHandler();

preview.onError((error, c) => {
  const normalized = normalizeError(error);
  return restError(normalized, c.get("telemetry").capture(error));
});
preview.notFound(() => restError(new VibeEasyError("preview.not_found")));

async function proxyPreview(
  c: AppContext,
  token: string,
  subpath: string,
  establishCookie: boolean,
) {
  const secret = c.env.SANDBOX_ACCESS_SECRET;
  if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");
  const appId = await verifyAndExtractWorkspaceId(token, secret);
  if (!appId) return restError(new VibeEasyError("preview.not_found"));
  const sandbox = getSandboxInstance(c.env, appId);
  const state = await new WorkspaceManager().inspect(sandbox);
  const response = await proxy.handleProxyRequest(
    sandbox,
    state,
    c.req.raw,
    subpath,
    state.dev_process_port ?? 5173,
  );
  if (!establishCookie || response.status === 101) return response;
  // Only a signed URL establishes the routing cookie on the sandbox origin.
  const headers = new Headers(response.headers);
  headers.append(
    "Set-Cookie",
    `ve_sandbox_token=${token}; Path=/; SameSite=Lax; HttpOnly; Secure`,
  );
  return new Response(response.body, { status: response.status, headers });
}

preview.all("/s/:token", async (c) => {
  if (!c.env.SANDBOX_ACCESS_SECRET)
    throw new Error("SANDBOX_ACCESS_SECRET is not configured");
  const token = c.req.param("token");
  if (!(await verifyAndExtractWorkspaceId(token, c.env.SANDBOX_ACCESS_SECRET)))
    return restError(new VibeEasyError("preview.not_found"));
  return c.redirect(`/s/${token}/`, 302);
});
preview.all("/s/:token/*", (c) => {
  const token = c.req.param("token");
  const url = new URL(c.req.url);
  return proxyPreview(
    c,
    token,
    `${url.pathname.slice(`/s/${token}`.length) || "/"}${url.search}`,
    true,
  );
});
preview.all("*", (c) => {
  const token = getCookie(c, "ve_sandbox_token");
  if (!token) return restError(new VibeEasyError("preview.not_found"));
  const url = new URL(c.req.url);
  return proxyPreview(c, token, `${url.pathname}${url.search}`, false);
});

// ---------- Top-level Worker: host-based routing ----------

/**
 * Routes requests based on hostname:
 * - sandbox hostname (e.g. sandbox.vibeeasy.dev) → preview proxy only
 * - everything else (e.g. api.vibeeasy.dev)      → platform API/auth/MCP
 *
 * This separates preview traffic from platform traffic at the origin level,
 * so platform cookies/auth are never on the same origin as untrusted Sandbox code.
 */
const app = new Hono<{ Bindings: Env }>();

app.all("*", (c) => {
  const hostname = new URL(c.req.url).hostname;
  const sandboxHostname = c.env?.SANDBOX_HOSTNAME;
  if (sandboxHostname && hostname === sandboxHostname) {
    return preview.fetch(c.req.raw, c.env);
  }
  return api.fetch(c.req.raw, c.env);
});

export default app;
