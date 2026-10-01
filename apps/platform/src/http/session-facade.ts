import {
  MAX_SIGN_IN_REQUEST_BYTES,
  SessionSignInSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import type { AppBindings } from "./context.js";

async function boundedJson(request: Request): Promise<unknown> {
  if (
    !request.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i)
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
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes),
    );
  } catch {
    return null;
  }
}

function copySetCookieHeaders(source: Response, target: Headers): void {
  if (
    "getSetCookie" in source.headers &&
    typeof source.headers.getSetCookie === "function"
  ) {
    const cookies = source.headers.getSetCookie();
    for (const cookie of cookies) {
      target.append("set-cookie", cookie);
    }
  } else {
    const cookie = source.headers.get("set-cookie");
    if (cookie) {
      target.set("set-cookie", cookie);
    }
  }
}

function browserOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return false;
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "none";
}

export function createSessionFacade() {
  const session = new Hono<AppBindings>();

  session.post("/sign-in", async (c) => {
    if (!browserOriginAllowed(c.req.raw)) return c.text("Forbidden", 403);
    const credentials = SessionSignInSchema.safeParse(
      await boundedJson(c.req.raw),
    );
    if (!credentials.success)
      return c.json({ error: "Invalid sign-in request" }, 400);
    const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
    const headers = new Headers();
    headers.set("content-type", "application/json");
    headers.set("origin", new URL(authUrl).origin);
    const userAgent = c.req.header("user-agent");
    if (userAgent) headers.set("user-agent", userAgent);

    const authReq = new Request(new URL("/api/auth/sign-in/email", authUrl), {
      method: "POST",
      headers,
      body: JSON.stringify(credentials.data),
    });

    const authRes = c.env.AUTH
      ? await c.env.AUTH.fetch(authReq)
      : await fetch(authReq);

    const responseHeaders = new Headers();
    copySetCookieHeaders(authRes, responseHeaders);
    responseHeaders.set(
      "content-type",
      authRes.headers.get("content-type") ?? "application/json",
    );

    const responseBody = await authRes.text();
    return new Response(responseBody, {
      status: authRes.status,
      headers: responseHeaders,
    });
  });

  session.post("/sign-out", async (c) => {
    if (!browserOriginAllowed(c.req.raw)) return c.text("Forbidden", 403);
    const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
    const headers = new Headers();
    headers.set("content-type", "application/json");
    headers.set("origin", new URL(authUrl).origin);
    const cookie = c.req.header("cookie");
    if (cookie) headers.set("cookie", cookie);
    const authorization = c.req.header("authorization");
    if (authorization) headers.set("authorization", authorization);

    const authReq = new Request(new URL("/api/auth/sign-out", authUrl), {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });

    const authRes = c.env.AUTH
      ? await c.env.AUTH.fetch(authReq)
      : await fetch(authReq);

    const responseHeaders = new Headers();
    copySetCookieHeaders(authRes, responseHeaders);
    responseHeaders.set(
      "content-type",
      authRes.headers.get("content-type") ?? "application/json",
    );

    const responseBody = await authRes.text();
    return new Response(responseBody, {
      status: authRes.status,
      headers: responseHeaders,
    });
  });

  session.get("/current", async (c) => {
    const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
    const headers = new Headers();
    const cookie = c.req.header("cookie");
    if (cookie) headers.set("cookie", cookie);
    const authorization = c.req.header("authorization");
    if (authorization) headers.set("authorization", authorization);

    const authReq = new Request(new URL("/api/auth/get-session", authUrl), {
      method: "GET",
      headers,
    });

    const authRes = c.env.AUTH
      ? await c.env.AUTH.fetch(authReq)
      : await fetch(authReq);

    const responseBody = await authRes.text();
    return new Response(responseBody, {
      status: authRes.status,
      headers: {
        "content-type":
          authRes.headers.get("content-type") ?? "application/json",
      },
    });
  });

  return session;
}
