import { restError, VibeEasyError } from "../errors.js";
import { DEV_SERVER_PORT } from "./native-io.js";
import {
  isPreviewObservation,
  PREVIEW_RESULT_HEADER,
} from "./preview-readiness.js";

export interface FetchableSandbox {
  fetch: (request: Request) => Promise<Response>;
  fetchPreviewObservation?: (request: Request) => Promise<Response>;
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
  "cf-container-target-port",
  "x-sandbox-port",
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
    if (key.toLowerCase() === PREVIEW_RESULT_HEADER) continue;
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
    state: { status: string },
    request: Request,
    subpath: string,
  ): Promise<Response> {
    const observation = isPreviewObservation(request);
    const annotate = (response: Response, result: string) => {
      if (!observation) return response;
      const headers = new Headers(response.headers);
      headers.set(PREVIEW_RESULT_HEADER, result);
      headers.set("Cache-Control", "no-store");
      return new Response(response.body, { status: response.status, headers });
    };
    const targetPort = DEV_SERVER_PORT;
    if (state.status !== "ready") {
      return annotate(
        restError(
          new VibeEasyError("preview.unavailable", {
            cause: new Error("workspace_not_ready"),
          }),
        ),
        "development_process_not_running",
      );
    }

    const url = new URL(request.url);
    const queryIndex = subpath.indexOf("?");
    const pathPart = queryIndex < 0 ? subpath : subpath.slice(0, queryIndex);
    const queryPart =
      queryIndex < 0 ? undefined : subpath.slice(queryIndex + 1);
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

    // Both HTTP and upgrades use one authorized, fixed-port native call.
    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      try {
        const upstreamReq = new Request(upstreamUrl, {
          method: "GET",
          headers,
        });
        const res = await sandbox.fetch(upstreamReq);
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

    const upstreamInit: RequestInit & { duplex: "half" } = {
      duplex: "half",
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
      upstreamInit.body = request.body;
    }

    try {
      const upstream = new Request(upstreamUrl, upstreamInit);
      const res = observation
        ? await sandbox.fetchPreviewObservation?.(upstream)
        : await sandbox.fetch(upstream);
      if (!res)
        return annotate(
          new Response(null, { status: 503 }),
          "observation_failed",
        );
      return annotate(
        new Response(res.body, {
          status: res.status,
          statusText: res.statusText,
          headers: sanitizeResponseHeaders(res.headers),
        }),
        res.status >= 200 && res.status < 400
          ? "available"
          : "application_unavailable",
      );
    } catch (error) {
      return annotate(
        restError(
          new VibeEasyError("preview.unavailable", {
            cause: new Error(
              error instanceof TypeError
                ? "proxy_type_error"
                : "proxy_provider_error",
            ),
          }),
        ),
        "observation_failed",
      );
    }
  }
}
