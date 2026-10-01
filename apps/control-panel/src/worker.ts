import {
  ControlPanelIdentitySchema,
  ControlPanelSignInSchema,
  errors,
  MAX_SIGN_IN_REQUEST_BYTES,
  parseProjectId,
} from "@vibeeasy/contracts";

const noStore = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const MAX_IDENTITY_RESPONSE_BYTES = 2048;

function problem(
  code:
    | "auth.required"
    | "auth.insufficient_scope"
    | "auth.unavailable"
    | "request.validation_failed",
): Response {
  const definition = errors[code];
  return Response.json(
    {
      type: `https://vibeeasy.dev/problems/${code}`,
      status: definition.status,
      code,
      title: definition.title,
      detail: definition.detail,
      retry: definition.retry,
      ...(definition.next_action
        ? { next_action: definition.next_action }
        : {}),
    },
    {
      status: definition.status,
      headers: { ...noStore, "Content-Type": "application/problem+json" },
    },
  );
}

async function identityBody(response: Response): Promise<unknown> {
  if (!response.headers.get("content-type")?.startsWith("application/json"))
    throw new Error("Invalid identity content type");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing identity body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IDENTITY_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error("Identity response too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

type ControlPanelRuntime = Pick<Env, "DASHBOARD_URL" | "PLATFORM_URL"> & {
  PLATFORM: { fetch(request: Request): Promise<Response> };
  ASSETS: { fetch(request: Request): Promise<Response> };
};

function originMatches(request: Request, dashboard: URL): boolean {
  return (
    request.headers.get("Origin") === dashboard.origin &&
    request.headers.get("Sec-Fetch-Site") !== "cross-site"
  );
}

async function formBody(request: Request): Promise<URLSearchParams | null> {
  if (
    !request.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  )
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_SIGN_IN_REQUEST_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return new URLSearchParams(new TextDecoder().decode(bytes));
}

function copyHostOnlyCookies(
  source: Response,
  secure: boolean,
): Headers | null {
  const headers = new Headers(noStore);
  const cookies = source.headers.getSetCookie();
  for (const cookie of cookies) {
    if (
      /;\s*domain=/i.test(cookie) ||
      !/;\s*httponly(?:;|$)/i.test(cookie) ||
      !/;\s*path=\/(?:;|$)/i.test(cookie) ||
      (secure && !/;\s*secure(?:;|$)/i.test(cookie))
    )
      return null;
    headers.append("Set-Cookie", cookie);
  }
  return headers;
}

function upstreamRequest(
  env: ControlPanelRuntime,
  path: string,
  init: RequestInit,
): Request {
  return new Request(new URL(path, env.PLATFORM_URL), init);
}

export async function handleControlPanel(
  request: Request,
  env: ControlPanelRuntime,
): Promise<Response> {
  const dashboard = new URL(env.DASHBOARD_URL);
  const incoming = new URL(request.url);
  if (incoming.origin !== dashboard.origin)
    return new Response("Not Found", { status: 404 });
  const projectMatch =
    /^\/api\/projects\/([^/]+)(\/workspace(?:\/ensure)?)?$/.exec(
      incoming.pathname,
    );
  const ensure = projectMatch?.[2] === "/workspace/ensure";
  if (ensure && request.method === "POST" && !originMatches(request, dashboard))
    return new Response("Forbidden", { status: 403, headers: noStore });
  if (
    (request.method === "GET" &&
      (incoming.pathname === "/api/projects" || (projectMatch && !ensure))) ||
    (request.method === "POST" && ensure)
  ) {
    if (projectMatch) {
      try {
        parseProjectId(projectMatch[1] ?? "");
      } catch {
        return problem("request.validation_failed");
      }
    }
    // Explicit mappings; Platform independently authorizes the session.
    const headers = new Headers({ Accept: "application/json" });
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    // Existing ensure framing; convergence and Project coordination remain Platform-owned.
    if (ensure) headers.set("Idempotency-Key", crypto.randomUUID());
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(
          env,
          `/v1${incoming.pathname.slice(4)}${incoming.search}`,
          { method: ensure ? "POST" : "GET", headers, signal: request.signal },
        ),
      );
      const responseHeaders = new Headers(noStore);
      const contentType = result.headers.get("Content-Type");
      if (contentType) responseHeaders.set("Content-Type", contentType);
      // Stream bounded Platform results; do not forward cookies, redirects or provider headers.
      return new Response(result.body, {
        status: result.status,
        headers: responseHeaders,
      });
    } catch {
      return problem("auth.unavailable");
    }
  }
  if (incoming.pathname === "/api/identity" && request.method === "GET") {
    const headers = new Headers();
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(env, "/v1/control-panel/identity", { headers }),
      );
      if (result.status === 200) {
        const identity = ControlPanelIdentitySchema.safeParse(
          await identityBody(result),
        );
        if (!identity.success) throw new Error("Invalid identity response");
        return Response.json(identity.data, { headers: noStore });
      }
      if (result.status === 401) return problem("auth.required");
      if (result.status === 403) return problem("auth.insufficient_scope");
      return problem("auth.unavailable");
    } catch {
      return problem("auth.unavailable");
    }
  }
  if (incoming.pathname === "/api/sign-in" && request.method === "POST") {
    if (!originMatches(request, dashboard))
      return new Response("Forbidden", { status: 403, headers: noStore });
    const form = await formBody(request);
    const credentials = ControlPanelSignInSchema.safeParse({
      email: form?.get("email"),
      password: form?.get("password"),
    });
    if (!credentials.success)
      return Response.redirect(new URL("/?login=failed", dashboard), 303);
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(env, "/session/sign-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(credentials.data),
        }),
      );
      if (!result.ok)
        return Response.redirect(new URL("/?login=failed", dashboard), 303);
      const headers = copyHostOnlyCookies(
        result,
        dashboard.protocol === "https:",
      );
      if (!headers?.has("Set-Cookie"))
        return new Response("Sign-in unavailable", {
          status: 503,
          headers: noStore,
        });
      headers.set("Location", dashboard.pathname || "/");
      return new Response(null, { status: 303, headers });
    } catch {
      return new Response("Sign-in unavailable", {
        status: 503,
        headers: noStore,
      });
    }
  }
  if (incoming.pathname === "/api/sign-out" && request.method === "POST") {
    if (!originMatches(request, dashboard))
      return new Response("Forbidden", { status: 403, headers: noStore });
    const headers = new Headers({ "Content-Type": "application/json" });
    const cookie = request.headers.get("Cookie");
    if (cookie) headers.set("Cookie", cookie);
    try {
      const result = await env.PLATFORM.fetch(
        upstreamRequest(env, "/session/sign-out", {
          method: "POST",
          headers,
          body: "{}",
        }),
      );
      if (!result.ok)
        return new Response("Sign-out unavailable", {
          status: 503,
          headers: noStore,
        });
      const responseHeaders = copyHostOnlyCookies(
        result,
        dashboard.protocol === "https:",
      );
      if (!responseHeaders)
        return new Response("Sign-out unavailable", {
          status: 503,
          headers: noStore,
        });
      responseHeaders.set("Location", dashboard.pathname || "/");
      return new Response(null, { status: 303, headers: responseHeaders });
    } catch {
      return new Response("Sign-out unavailable", {
        status: 503,
        headers: noStore,
      });
    }
  }
  if (incoming.pathname.startsWith("/api/"))
    return new Response("Not Found", { status: 404, headers: noStore });
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  headers.set("Referrer-Policy", "same-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(asset.body, { status: asset.status, headers });
}

export default { fetch: handleControlPanel };
