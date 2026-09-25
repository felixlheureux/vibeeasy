import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { normalizeError, restError, VibeEasyError } from "../errors.js";
import type { AppBindings, AppContext } from "../http/context.js";
import { verifyAndExtractWorkspaceId } from "../ide/preview-token.js";
import { requestTelemetry } from "../observability.js";
import { SandboxProxyHandler } from "./proxy.js";
import { getSandboxInstance } from "./runtime.js";
import { WorkspaceManager } from "./workspace.js";

export function createPreviewApp() {
  const preview = new Hono<AppBindings>();
  const proxy = new SandboxProxyHandler();

  preview.use("*", async (c, next) => {
    c.set("telemetry", requestTelemetry(c.env));
    if (c.env.PROJECT_PREVIEW) {
      c.set("projectPreview", c.env.PROJECT_PREVIEW);
    }
    await next();
  });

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

    const projectId = await verifyAndExtractWorkspaceId(token, secret);
    if (!projectId) return restError(new VibeEasyError("preview.not_found"));

    const sandbox = getSandboxInstance(c.env, projectId);
    const state = await new WorkspaceManager().inspect(sandbox);
    const response = await proxy.handleProxyRequest(
      sandbox,
      state,
      c.req.raw,
      subpath,
      state.dev_process_port ?? 5173,
    );

    if (!establishCookie || response.status === 101) return response;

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
    if (
      !(await verifyAndExtractWorkspaceId(token, c.env.SANDBOX_ACCESS_SECRET))
    )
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

  return preview;
}
