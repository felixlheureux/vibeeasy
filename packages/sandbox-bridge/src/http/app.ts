import { OpenAPIHono } from "@hono/zod-openapi";
import { createAuthMiddleware } from "./auth.js";
import { handleHttpError } from "./errors.js";
import {
  getStateRoute,
  ensureRoute,
  execRoute,
  checkpointRoute,
  recreateRoute,
  stopRoute,
} from "./openapi.js";
import { getSandboxInstance, type SandboxEnv } from "../sandbox/runtime.js";
import { WorkspaceManager } from "../sandbox/workspace.js";
import { SandboxProxyHandler } from "../sandbox/proxy.js";
import { createWorkspaceToken, verifyAndExtractWorkspaceId } from "../platform/tokens.js";

// Cache workspace managers per workspace id within the Worker isolate
const workspaceManagers = new Map<string, WorkspaceManager>();

function getWorkspaceManager(workspaceId: string): WorkspaceManager {
  let mgr = workspaceManagers.get(workspaceId);
  if (!mgr) {
    mgr = new WorkspaceManager();
    workspaceManagers.set(workspaceId, mgr);
  }
  return mgr;
}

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

  // Signed Sandbox Preview Proxy (/s/:token/*)
  app.all("/s/:token/*", async (c) => {
    const token = c.req.param("token");
    const currentEnv = resolveEnv(c);
    const secret = currentEnv.PREVIEW_SECRET || "vibeeasy-preview-dev-secret";

    const workspaceId = await verifyAndExtractWorkspaceId(token, secret);
    if (!workspaceId) {
      return c.text("Unauthorized: Invalid or tampered preview token", 401);
    }

    const sandbox = getSandboxInstance(currentEnv, workspaceId);
    const mgr = getWorkspaceManager(workspaceId);
    const state = await mgr.inspect(sandbox);

    // Extract subpath after /s/:token
    const url = new URL(c.req.url);
    const prefix = `/s/${token}`;
    const subpath = url.pathname.slice(prefix.length) || "/";

    return proxy.handleProxyRequest(sandbox, state, c.req.raw, subpath, state.dev_process_port || 5173);
  });

  // Protected /v1/* API Routes
  const api = new OpenAPIHono<{ Bindings: SandboxEnv }>();
  api.use("*", (c, next) => {
    const currentEnv = resolveEnv(c);
    return createAuthMiddleware(currentEnv.API_SECRET)(c, next);
  });

  api.openapi(getStateRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);
    const state = await mgr.inspect(sandbox);

    return c.json(
      {
        workspace: {
          workspace_id: id,
          status: state.status,
          branch: state.branch,
          head_sha: state.head_sha,
          dev_process_id: state.dev_process_id,
          dev_process_port: state.dev_process_port,
        },
      },
      200
    );
  });

  api.openapi(ensureRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);

    const state = await mgr.ensure(sandbox, {
      repository: body.repository,
      branch: body.branch,
      devCommand: body.dev_command,
      devPort: body.dev_port,
    });

    const secret = currentEnv.PREVIEW_SECRET || "vibeeasy-preview-dev-secret";
    const token = await createWorkspaceToken(id, secret);
    const origin = new URL(c.req.url).origin;
    const previewUrl = `${origin}/s/${token}/`;

    return c.json(
      {
        workspace: {
          workspace_id: id,
          status: state.status,
          branch: state.branch,
          head_sha: state.head_sha,
          dev_process_id: state.dev_process_id,
          dev_process_port: state.dev_process_port,
        },
        preview_url: previewUrl,
      },
      200
    );
  });

  api.openapi(execRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);

    const result = await mgr.exec(
      sandbox,
      body.command,
      body.args,
      body.cwd,
      body.env,
      body.timeout_ms
    );

    return c.json(result, 200);
  });

  api.openapi(checkpointRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);

    const result = await mgr.checkpoint(sandbox, body.message, body.branch);
    return c.json(result, 200);
  });

  api.openapi(recreateRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);

    await mgr.recreate(sandbox);
    return c.json({ status: "cold", message: "Workspace reset" }, 200);
  });

  api.openapi(stopRoute, async (c) => {
    const { id } = c.req.valid("param");
    const currentEnv = resolveEnv(c);
    const sandbox = getSandboxInstance(currentEnv, id);
    const mgr = getWorkspaceManager(id);

    await mgr.stop(sandbox);
    return c.json({ status: "stopped" }, 200);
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

  return app;
}
