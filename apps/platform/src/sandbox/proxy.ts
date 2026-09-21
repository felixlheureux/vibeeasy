import type { WorkspaceStatusResult } from "./workspace.js";

export interface FetchableSandbox {
  fetch: (request: Request) => Promise<Response>;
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

/** Cookie names that Sandbox responses must not set. */
const RESERVED_COOKIE_NAMES = ["ve_sandbox_token"];

function sanitizeRequestHeaders(
  original: Headers,
  targetHost: string,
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
 * so generated apps cannot overwrite platform preview-control cookies.
 */
function sanitizeResponseHeaders(original: Headers): Headers {
  const headers = new Headers();
  for (const [key, value] of original) {
    if (key.toLowerCase() === "set-cookie") {
      // Parse cookie name from "name=value; ..." format
      const cookieName = value.split("=")[0]?.trim().toLowerCase();
      if (
        cookieName &&
        RESERVED_COOKIE_NAMES.some((r) => r.toLowerCase() === cookieName)
      ) {
        continue; // Strip reserved cookie
      }
    }
    headers.append(key, value);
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
      return new Response(
        `Workspace is not ready (current status: ${state.status})`,
        {
          status: 503,
          headers: { "Content-Type": "text/plain" },
        },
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
      `localhost:${targetPort}`,
      targetPort,
      url.host,
      url.protocol.replace(":", ""),
    );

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
      } catch (err: unknown) {
        if (canRetry && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 100 * attempt));
          continue;
        }
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(`Error proxying to sandbox preview: ${msg}`, {
          status: 502,
          headers: { "Content-Type": "text/plain" },
        });
      }
    }
    return new Response("Unexpected proxy termination", { status: 502 });
  }
}
