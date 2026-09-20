import { OpenAPIHono } from "@hono/zod-openapi";
import { getCookie } from "hono/cookie";
import { createAuthMiddleware } from "./auth.js";
import { BridgeError, handleHttpError } from "./errors.js";
import {
  checkpointRoute,
  destroyRoute,
  ensureRoute,
  execRoute,
  getFilesRoute,
  getLogsRoute,
  getStateRoute,
  hydrateRoute,
} from "./openapi.js";
import { listWorkspaceFiles, readWorkspaceFile, writeWorkspaceFile } from "../sandbox/files.js";
import { getDevServerLogs, runCommand } from "../sandbox/processes.js";
import { SandboxProxyHandler } from "../sandbox/proxy.js";
import { getSandboxInstance, withKeepAlive, type SandboxEnv } from "../sandbox/runtime.js";
import { WorkspaceManager } from "../sandbox/workspace.js";
import { createWorkspaceToken, verifyAndExtractWorkspaceId } from "../platform/tokens.js";

export function createApp(defaultEnv: SandboxEnv) {
  const app = new OpenAPIHono<{ Bindings: SandboxEnv }>();
  const proxy = new SandboxProxyHandler();

  const resolveEnv = (c: { env?: SandboxEnv }): SandboxEnv => {
    return c.env && c.env.Sandbox ? c.env : defaultEnv;
  };

  app.onError((err, c) => {
    return handleHttpError(err, c);
  });

  // Health check
  app.get("/health", (c) => {
    return c.json({ status: "healthy", timestamp: new Date().toISOString() });
  });

  // Signed Sandbox Preview Proxy (/s/:token and /s/:token/*)
  app.all("/s/:token", async (c) => {
    return c.redirect(`/s/${c.req.param("token")}/`, 302);
  });

  app.all("/s/:token/*", async (c) => {
    const token = c.req.param("token");
    const currentEnv = resolveEnv(c);
    const secret = currentEnv.SANDBOX_ACCESS_SECRET || currentEnv.PREVIEW_SECRET;

    if (!secret) {
      return c.text("Configuration Error: SANDBOX_ACCESS_SECRET is missing", 500);
    }

    const workspaceId = await verifyAndExtractWorkspaceId(token, secret);
    if (!workspaceId) {
      return c.text("Not Found: Invalid or expired sandbox access token", 404);
    }

    const sandbox = getSandboxInstance(currentEnv, workspaceId);
    const mgr = new WorkspaceManager();
    const state = await mgr.inspect(sandbox);

    // Extract subpath after /s/:token
    const url = new URL(c.req.url);
    const prefix = `/s/${token}`;
    const subpath = url.pathname.slice(prefix.length) || "/";

    const res = await proxy.handleProxyRequest(sandbox, state, c.req.raw, subpath, state.dev_process_port || 5173);
    const headers = new Headers(res.headers);
    headers.append("Set-Cookie", `ve_sandbox_token=${token}; Path=/; SameSite=Lax; HttpOnly`);
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  });

  // Protected /v1/* API Routes
  const api = new OpenAPIHono<{ Bindings: SandboxEnv }>();
  api.use("/v1/*", (c, next) => {
    const currentEnv = resolveEnv(c);
    const bypassDevAuth = currentEnv.LOCAL_DEV_AUTH_BYPASS === "true";
    return createAuthMiddleware(currentEnv.API_SECRET, bypassDevAuth)(c, next);
  });

  api.openapi(getStateRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = new WorkspaceManager();
    const state = await mgr.inspect(sandbox);

    return c.json(
      {
        workspace: {
          workspace_id: id,
          status: state.status,
          branch: state.branch,
          head_sha: state.head_sha,
          dev_process_id: state.dev_process_id,
          dev_process_pid: state.dev_process_pid,
          dev_process_port: state.dev_process_port,
        },
      },
      200
    );
  });

  api.openapi(hydrateRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = new WorkspaceManager();

    await withKeepAlive(sandbox, () =>
      mgr.hydrate(sandbox, { repository_full_name: body.repository_full_name, branch: body.branch })
    );

    return c.json({ status: "cold", message: "Workspace hydrated" }, 200);
  });

  api.openapi(ensureRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = new WorkspaceManager();

    const state = await withKeepAlive(sandbox, () =>
      mgr.ensure(sandbox, {
        repository_full_name: body.repository_full_name,
        branch: body.branch,
      })
    );

    const secret = currentEnv.SANDBOX_ACCESS_SECRET || currentEnv.PREVIEW_SECRET;
    if (!secret) {
      throw new BridgeError("INTERNAL_ERROR", "SANDBOX_ACCESS_SECRET is not configured", 500);
    }

    const token = await createWorkspaceToken(id, secret);
    const origin = new URL(c.req.url).origin;
    const sandboxUrl = `${origin}/s/${token}/`;

    return c.json(
      {
        workspace: {
          workspace_id: id,
          status: state.status,
          branch: state.branch,
          head_sha: state.head_sha,
          dev_process_id: state.dev_process_id,
          dev_process_pid: state.dev_process_pid,
          dev_process_port: state.dev_process_port,
        },
        sandbox_url: sandboxUrl,
        timings_ms: state.timings_ms,
      },
      200
    );
  });

  api.openapi(execRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);

    const result = await withKeepAlive(sandbox, () =>
      runCommand(sandbox, body.argv as [string, ...string[]], {
        cwd: body.cwd,
        env: body.env,
        timeoutMs: body.timeout_ms,
      })
    );

    return c.json(result, 200);
  });

  api.openapi(checkpointRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = new WorkspaceManager();

    const result = await withKeepAlive(sandbox, () => mgr.checkpoint(sandbox, body.message));
    return c.json(result, 200);
  });

  api.openapi(getFilesRoute, async (c) => {
    const { id } = c.req.valid("param");
    const query = c.req.valid("query");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);

    try {
      const files = await listWorkspaceFiles(sandbox, query.path || "");
      return c.json({ files }, 200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Path traversal") || msg.includes("null bytes")) {
        throw new BridgeError("VALIDATION_ERROR", msg, 400);
      }
      throw new BridgeError("INTERNAL_ERROR", `Failed to list files: ${msg}`, 500);
    }
  });

  api.openapi(getLogsRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);

    const logs = await getDevServerLogs(sandbox);
    return c.json(logs, 200);
  });

  api.openapi(destroyRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = new WorkspaceManager();

    await mgr.destroy(sandbox);
    return c.json({ status: "stopped", message: "Workspace destroyed" }, 200);
  });

  // Dedicated single file raw endpoints
  api.get("/v1/workspaces/:id/file", async (c) => {
    const id = c.req.param("id");
    const filePath = c.req.query("path");
    if (!filePath) {
      throw new BridgeError("VALIDATION_ERROR", "Query parameter 'path' is required", 400);
    }

    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);

    try {
      const bytes = await readWorkspaceFile(sandbox, filePath);
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Path traversal") || msg.includes("null bytes")) {
        throw new BridgeError("VALIDATION_ERROR", msg, 400);
      }
      throw new BridgeError("NOT_FOUND", `File not found: ${msg}`, 404);
    }
  });

  api.put("/v1/workspaces/:id/file", async (c) => {
    const id = c.req.param("id");
    const filePath = c.req.query("path");
    if (!filePath) {
      throw new BridgeError("VALIDATION_ERROR", "Query parameter 'path' is required", 400);
    }

    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);

    try {
      const bodyBuf = await c.req.raw.arrayBuffer();
      await writeWorkspaceFile(sandbox, filePath, new Uint8Array(bodyBuf));
      return c.json({ status: "ok" }, 200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Path traversal") || msg.includes("null bytes")) {
        throw new BridgeError("VALIDATION_ERROR", msg, 400);
      }
      throw new BridgeError("INTERNAL_ERROR", `Failed to write file: ${msg}`, 500);
    }
  });

  app.route("/", api);

  // OpenAPI spec documentation
  app.doc("/doc", {
    openapi: "3.0.0",
    info: {
      title: "VibeEasy Sandbox Bridge API",
      version: "1.0.0",
      description: "Thin adapter between VibeEasy control plane and Cloudflare Sandbox",
    },
  });

  // Fallback for subresources (Vite scripts, CSS, assets, HMR WebSocket) authenticated by ve_sandbox_token cookie
  app.all("*", async (c) => {
    const currentEnv = resolveEnv(c);
    const secret = currentEnv.SANDBOX_ACCESS_SECRET || currentEnv.PREVIEW_SECRET;
    if (!secret) {
      return c.text("Not Found", 404);
    }

    const token = getCookie(c, "ve_sandbox_token");
    if (!token) {
      return c.text("Not Found", 404);
    }

    const workspaceId = await verifyAndExtractWorkspaceId(token, secret);
    if (!workspaceId) {
      return c.text("Not Found: Invalid or expired sandbox access token", 404);
    }

    const sandbox = getSandboxInstance(currentEnv, workspaceId);
    const mgr = new WorkspaceManager();
    const state = await mgr.inspect(sandbox);

    const url = new URL(c.req.url);
    return proxy.handleProxyRequest(sandbox, state, c.req.raw, url.pathname + url.search, state.dev_process_port || 5173);
  });

  return app;
}
