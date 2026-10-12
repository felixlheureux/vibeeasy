import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { restError, VibeEasyError } from "../errors.js";
import type { AppBindings, AppContext } from "../http/context.js";
import { verifyPreviewToken } from "../ide/preview-token.js";
import { requestTelemetry } from "../observability.js";
import { previewEmbeddingResponse } from "./preview-embedding.js";
import {
  isPreviewObservation,
  PREVIEW_RESULT_HEADER,
} from "./preview-readiness.js";
import { SandboxProxyHandler } from "./proxy.js";
import { getProjectSandbox } from "./runtime.js";

export function getPreviewCookieName(isSecure: boolean): string {
  return isSecure ? "__Host-ve_preview" : "ve_preview";
}

export function extractPreviewToken(c: AppContext): string | null {
  return (
    getCookie(c, "__Host-ve_preview") ?? getCookie(c, "ve_preview") ?? null
  );
}

export function buildBootstrapCookieHeader(
  token: string,
  isSecure: boolean,
  ttlSeconds = 86400,
): string {
  const cookieName = getPreviewCookieName(isSecure);
  const secureFlag = isSecure ? "; Secure" : "";
  return `${cookieName}=${token}; Path=/; SameSite=Lax; HttpOnly${secureFlag}; Max-Age=${ttlSeconds}`;
}

export function createBootstrapRedirectResponse(
  targetUrl: string,
  token: string,
  isSecure: boolean,
  ttlSeconds: number,
): Response {
  const cookieHeader = buildBootstrapCookieHeader(token, isSecure, ttlSeconds);
  const headers = new Headers();
  headers.set("Location", targetUrl);
  headers.set("Set-Cookie", cookieHeader);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  headers.set("Pragma", "no-cache");
  headers.set("Referrer-Policy", "no-referrer");

  return new Response(null, {
    status: 302,
    headers,
  });
}

export function createPreviewApp() {
  const preview = new Hono<AppBindings>();
  const proxy = new SandboxProxyHandler();

  preview.use("*", async (c, next) => {
    let lifetime: Pick<ExecutionContext, "waitUntil"> | undefined;
    try {
      lifetime = c.executionCtx;
    } catch {
      /* Node request harness. */
    }
    c.set(
      "telemetry",
      requestTelemetry(c.env, undefined, undefined, undefined, lifetime),
    );
    if (c.env.PROJECT_PREVIEW) {
      c.set("projectPreview", c.env.PROJECT_PREVIEW);
    }
    if (!c.get("projectPreview"))
      return restError(new VibeEasyError("preview.not_found"));
    await next();
  });

  preview.onError((error, c) => {
    const errorId = c.get("telemetry").capture(error);
    const response = restError(error, errorId);
    if (isPreviewObservation(c.req.raw)) {
      response.headers.set(PREVIEW_RESULT_HEADER, "observation_failed");
      response.headers.set("Cache-Control", "no-store");
    }
    return response;
  });

  preview.notFound(() => restError(new VibeEasyError("preview.not_found")));

  // Query-parameter bootstrap middleware (e.g. ?ve_token=... on per-project host)
  preview.use("*", async (c, next) => {
    const projectPreview = c.get("projectPreview");
    if (!projectPreview)
      return restError(new VibeEasyError("preview.not_found"));
    if (!projectPreview) {
      return next();
    }

    const url = new URL(c.req.raw.url);
    const queryToken = url.searchParams.get("ve_token");

    if (queryToken && !url.pathname.startsWith("/s/")) {
      const secret = c.env.SANDBOX_ACCESS_SECRET;
      if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");

      const claims = await verifyPreviewToken(queryToken, secret, {
        expectedProjectId: projectPreview.projectId,
        expectedPurpose: "preview",
      });

      if (!claims) {
        return restError(new VibeEasyError("preview.not_found"));
      }

      url.searchParams.delete("ve_token");
      const remainingSearch = url.searchParams.toString();
      const cleanTarget =
        `${url.pathname}${remainingSearch ? `?${remainingSearch}` : ""}` || "/";

      const isSecure =
        url.protocol === "https:" ||
        c.env.VIBEEASY_ENVIRONMENT === "production";
      const ttlSeconds = claims.expiresAt
        ? Math.max(0, Math.floor((claims.expiresAt - Date.now()) / 1000))
        : 86400;

      return createBootstrapRedirectResponse(
        cleanTarget,
        queryToken,
        isSecure,
        ttlSeconds,
      );
    }

    return next();
  });

  async function proxyPreview(
    c: AppContext,
    projectId: string,
    subpath: string,
  ) {
    const sandbox = getProjectSandbox(c.env, projectId);
    const role = await sandbox.inspectRole("dev");
    const state = { status: role?.state === "running" ? "ready" : "cold" };
    const response = await proxy.handleProxyRequest(
      sandbox,
      state,
      c.req.raw,
      subpath,
    );

    return previewEmbeddingResponse(response, c.env.DASHBOARD_URL);
  }

  // Path-based bootstrap: /s/:token
  preview.all("/s/:token", async (c) => {
    const secret = c.env.SANDBOX_ACCESS_SECRET;
    if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");

    const token = c.req.param("token");
    const projectPreview = c.get("projectPreview");
    if (!projectPreview)
      return restError(new VibeEasyError("preview.not_found"));

    const claims = await verifyPreviewToken(token, secret, {
      expectedProjectId: projectPreview.projectId,
      expectedPurpose: "preview",
    });

    if (!claims) {
      return restError(new VibeEasyError("preview.not_found"));
    }

    const url = new URL(c.req.raw.url);
    const isSecure =
      url.protocol === "https:" || c.env.VIBEEASY_ENVIRONMENT === "production";
    const ttlSeconds = claims.expiresAt
      ? Math.max(0, Math.floor((claims.expiresAt - Date.now()) / 1000))
      : 86400;
    return createBootstrapRedirectResponse("/", token, isSecure, ttlSeconds);
  });

  // Path-based bootstrap with subpath: /s/:token/*
  preview.all("/s/:token/*", async (c) => {
    const secret = c.env.SANDBOX_ACCESS_SECRET;
    if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");

    const token = c.req.param("token");
    const projectPreview = c.get("projectPreview");
    if (!projectPreview)
      return restError(new VibeEasyError("preview.not_found"));

    const claims = await verifyPreviewToken(token, secret, {
      expectedProjectId: projectPreview.projectId,
      expectedPurpose: "preview",
    });

    if (!claims) {
      return restError(new VibeEasyError("preview.not_found"));
    }

    const url = new URL(c.req.raw.url);
    const subpath = `${url.pathname.slice(`/s/${token}`.length) || "/"}${url.search}`;

    const isSecure =
      url.protocol === "https:" || c.env.VIBEEASY_ENVIRONMENT === "production";
    const ttlSeconds = claims.expiresAt
      ? Math.max(0, Math.floor((claims.expiresAt - Date.now()) / 1000))
      : 86400;
    return createBootstrapRedirectResponse(
      subpath,
      token,
      isSecure,
      ttlSeconds,
    );
  });

  // Ordinary browsing requests: requires valid control cookie
  preview.all("*", async (c) => {
    const token = extractPreviewToken(c);
    if (!token) return restError(new VibeEasyError("preview.not_found"));

    const secret = c.env.SANDBOX_ACCESS_SECRET;
    if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");

    const projectPreview = c.get("projectPreview");
    if (!projectPreview)
      return restError(new VibeEasyError("preview.not_found"));
    const claims = await verifyPreviewToken(token, secret, {
      expectedProjectId: projectPreview.projectId,
      expectedPurpose: "preview",
    });

    if (!claims) return restError(new VibeEasyError("preview.not_found"));

    const url = new URL(c.req.raw.url);
    return proxyPreview(
      c,
      projectPreview.projectInternalId,
      `${url.pathname}${url.search}`,
    );
  });

  return preview;
}
