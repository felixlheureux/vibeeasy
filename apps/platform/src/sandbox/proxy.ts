import { restError, VibeEasyError } from "../errors.js";
import type { WorkspaceStatusResult } from "./workspace.js";

export interface FetchableSandbox {
  fetch: (request: Request) => Promise<Response>;
  wsConnect: (request: Request, port: number) => Promise<Response>;
}

/**
 * Headers that must never be forwarded from the platform request
 * into untrusted generated application code running in the Sandbox.
 */
const STRIPPED_REQUEST_HEADERS = [
  "authorization",
  "cookie",
  // Cloudflare identity/internal headers
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "cf-worker",
  "true-client-ip",
];

/** Prefix-based stripping: remove all headers starting with these prefixes. */
const STRIPPED_REQUEST_PREFIXES = ["x-vibeeasy-", "x-forwarded-"];

/** Cookie names that Sandbox responses must not set, and must not receive from control plane. */
export const RESERVED_COOKIE_NAMES = [
  "__host-ve_preview",
  "ve_preview",
  "ve_sandbox_token",
  "__host-ve_sandbox_token",
];

export function isReservedCookieName(name: string): boolean {
  const lower = name.toLowerCase();
  return RESERVED_COOKIE_NAMES.some((r) => r.toLowerCase() === lower);
}

export function isPlatformAuthCookieName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.startsWith("better-auth.") ||
    lower.startsWith("__secure-better-auth.") ||
    lower.startsWith("better_auth") ||
    lower.startsWith("vibeeasy_") ||
    lower.startsWith("ve_auth")
  );
}

export function sanitizeInboundCookie(
  cookieHeader: string | null,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  const allowed: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf("=");
    const name = eqIdx === -1 ? trimmed : trimmed.slice(0, eqIdx).trim();
    if (isReservedCookieName(name) || isPlatformAuthCookieName(name)) {
      continue;
    }
    allowed.push(trimmed);
  }

  return allowed.length > 0 ? allowed.join("; ") : null;
}

function sanitizeRequestHeaders(
  original: Headers,
  targetPort: number,
  forwardedHost: string,
  forwardedProto: string,
): Headers {
  const headers = new Headers();
  for (const [key, value] of original) {
    const lower = key.toLowerCase();
    if (STRIPPED_REQUEST_HEADERS.includes(lower)) continue;
    if (STRIPPED_REQUEST_PREFIXES.some((p) => lower.startsWith(p))) continue;
    headers.append(key, value);
  }

  // Preserve only non-platform application cookies
  const sanitizedCookie = sanitizeInboundCookie(original.get("cookie"));
  if (sanitizedCookie) {
    headers.set("Cookie", sanitizedCookie);
  }

  // Set our own proxy headers
  headers.set("Host", `localhost:${targetPort}`);
  headers.set("x-forwarded-host", forwardedHost);
  headers.set("x-forwarded-proto", forwardedProto);
  headers.set("x-vibeeasy-sandbox-proxy", "1");
  headers.set("x-vibeeasy-sandbox-port", String(targetPort));
  headers.set("cf-container-target-port", String(targetPort));
  return headers;
}

/**
 * Strips reserved Set-Cookie headers from the upstream Sandbox response
 * so generated apps cannot overwrite or delete platform preview-control cookies.
 * Preserves all non-reserved application Set-Cookie headers individually.
 */
export function sanitizeResponseHeaders(original: Headers): Headers {
  const headers = new Headers();
  for (const [key, value] of original) {
    if (key.toLowerCase() === "set-cookie") {
      continue;
    }
    headers.append(key, value);
  }

  const fallbackCookie = original.get("set-cookie");
  const setCookies =
    typeof original.getSetCookie === "function"
      ? original.getSetCookie()
      : fallbackCookie
        ? [fallbackCookie]
        : [];

  for (const cookieStr of setCookies) {
    const eqIdx = cookieStr.indexOf("=");
    const cookieName =
      eqIdx === -1 ? cookieStr.trim() : cookieStr.slice(0, eqIdx).trim();
    if (cookieName && isReservedCookieName(cookieName)) {
      continue; // Strip reserved control cookie overwrite/delete attempt
    }
    headers.append("Set-Cookie", cookieStr);
  }

  return headers;
}

export class SandboxProxyHandler {
  async handleProxyRequest(
    sandbox: FetchableSandbox,
    state: WorkspaceStatusResult,
    request: Request,
    subpath: string,
    targetPort = 5173,
  ): Promise<Response> {
    if (state.status !== "ready") {
      return restError(
        new VibeEasyError("preview.unavailable", {
          cause: new Error("workspace_not_ready"),
        }),
      );
    }

    const url = new URL(request.url);
    const [pathPart, queryPart] = subpath.split("?");
    const cleanPath = pathPart || "/";
    const normalizedPath = cleanPath.startsWith("/")
      ? cleanPath
      : `/${cleanPath}`;
    const queryString =
      queryPart !== undefined && queryPart.length > 0 ? `?${queryPart}` : "";
    const upstreamUrl = `http://localhost:${targetPort}${normalizedPath}${queryString}`;

    const headers = sanitizeRequestHeaders(
      request.headers,
      targetPort,
      url.host,
      url.protocol.replace(":", ""),
    );

    // An upgrade is a single connection attempt, even though its HTTP method is
    // GET. The Sandbox SDK's authenticated port route handles the handshake.
    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      try {
        const upstreamReq = new Request(upstreamUrl, {
          method: "GET",
          headers,
        });
        const res = await sandbox.wsConnect(upstreamReq, targetPort);
        if (res.status !== 101 || !res.webSocket) {
          return restError(
            new VibeEasyError("preview.unavailable", {
              cause: new Error("websocket_upgrade_rejected"),
            }),
          );
        }
        return new Response(null, {
          status: 101,
          headers: sanitizeResponseHeaders(res.headers),
          webSocket: res.webSocket,
        });
      } catch (error) {
        return restError(
          new VibeEasyError("preview.unavailable", {
            cause: new Error(
              error instanceof TypeError
                ? "proxy_type_error"
                : "proxy_provider_error",
            ),
          }),
        );
      }
    }

    const upstreamInit: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
      upstreamInit.body = request.body;
    }

    const canRetry = request.method === "GET" || request.method === "HEAD";
    const maxAttempts = canRetry ? 3 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const upstreamReq = new Request(upstreamUrl.toString(), upstreamInit);
      try {
        const res = await sandbox.fetch(upstreamReq);
        if (canRetry && res.status >= 500 && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 100 * attempt));
          continue;
        }
        // Sanitize response headers before returning
        const responseHeaders = sanitizeResponseHeaders(res.headers);
        return new Response(res.body, {
          status: res.status,
          headers: responseHeaders,
        });
      } catch (error) {
        if (canRetry && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 100 * attempt));
          continue;
        }
        return restError(
          new VibeEasyError("preview.unavailable", {
            cause: new Error(
              error instanceof TypeError
                ? "proxy_type_error"
                : "proxy_provider_error",
            ),
          }),
        );
      }
    }
    return restError(
      new VibeEasyError("preview.unavailable", {
        cause: new Error("proxy_retry_exhausted"),
      }),
    );
  }
}
