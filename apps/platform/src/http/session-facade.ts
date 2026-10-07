import {
  ControlPanelChangePasswordSchema,
  ControlPanelRevokeOtherSessionsSchema,
  ControlPanelSignUpSchema,
  MAX_SIGN_IN_REQUEST_BYTES,
  SessionSignInSchema,
  SessionSignOutSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import type { AppBindings } from "./context.js";

async function boundedJson(
  request: Request | Response,
  maxBytes = MAX_SIGN_IN_REQUEST_BYTES,
): Promise<unknown> {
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
    if (size > maxBytes) {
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

  for (const operation of [
    "change-password",
    "revoke-other-sessions",
  ] as const) {
    session.post(`/${operation}`, async (c) => {
      c.header("Cache-Control", "no-store");
      if (!c.req.header("Origin") || !browserOriginAllowed(c.req.raw))
        return c.text("Forbidden", 403);
      const body = await boundedJson(c.req.raw).catch(() => null);
      const parsed = (
        operation === "change-password"
          ? ControlPanelChangePasswordSchema.transform((password) => ({
              currentPassword: password.current_password,
              newPassword: password.new_password,
              revokeOtherSessions: true,
            }))
          : ControlPanelRevokeOtherSessionsSchema
      ).safeParse(body);
      if (!parsed.success)
        return c.json({ error: "Invalid security request" }, 400);
      const cookie = c.req.header("Cookie");
      if (!cookie) return c.json({ error: "Session required" }, 401);
      const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
      const request = new Request(new URL(`/api/auth/${operation}`, authUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: new URL(authUrl).origin,
          Cookie: cookie,
        },
        body: JSON.stringify(parsed.data),
      });
      let result: Response;
      try {
        result = c.env.AUTH
          ? await c.env.AUTH.fetch(request)
          : await fetch(request);
        await result.body?.cancel();
      } catch {
        // Credential transports can throw errors containing request values.
        throw new VibeEasyError("auth.outcome_unknown", {
          cause: new Error("auth_security_mutation_unconfirmed"),
        });
      }
      if (result.status === 400)
        return c.json(
          {
            error:
              "Password change rejected. Check your current password and new password.",
          },
          400,
        );
      if (result.status === 401 || result.status === 403)
        return c.json({ error: "Session required" }, 401);
      if (result.status !== 200)
        throw new VibeEasyError("auth.outcome_unknown", {
          cause: new Error("auth_security_mutation_unconfirmed"),
        });
      const headers = new Headers({ "Cache-Control": "no-store" });
      copySetCookieHeaders(result, headers);
      // Password change rotates the session; losing that cookie is an unknown outcome.
      if (operation === "change-password" && !headers.has("Set-Cookie"))
        throw new VibeEasyError("auth.outcome_unknown", {
          cause: new Error("auth_security_cookie_missing"),
        });
      return new Response(null, { status: 204, headers });
    });
  }

  for (const operation of ["sign-in", "sign-up", "sign-out"] as const) {
    session.post(`/${operation}`, async (c) => {
      if (!browserOriginAllowed(c.req.raw)) return c.text("Forbidden", 403);
      const schema =
        operation === "sign-out"
          ? SessionSignOutSchema
          : operation === "sign-up"
            ? ControlPanelSignUpSchema
            : SessionSignInSchema;
      const parsed = schema.safeParse(await boundedJson(c.req.raw));
      if (!parsed.success)
        return c.json({ error: "Invalid credential request" }, 400);
      const input =
        operation === "sign-up"
          ? { ...parsed.data, name: "VibeEasy user" }
          : parsed.data;
      const authUrl = c.env.BETTER_AUTH_URL ?? "http://localhost:8788";
      const headers = new Headers({
        "Content-Type": "application/json",
        Origin: new URL(authUrl).origin,
      });
      const cookie = c.req.header("Cookie");
      if (cookie) headers.set("Cookie", cookie);
      const request = new Request(
        new URL(
          operation === "sign-out"
            ? "/api/auth/sign-out"
            : `/api/auth/${operation}/email`,
          authUrl,
        ),
        {
          method: "POST",
          headers,
          body: JSON.stringify(input),
        },
      );
      let result: Response;
      try {
        result = c.env.AUTH
          ? await c.env.AUTH.fetch(request)
          : await fetch(request);
      } catch (cause) {
        throw new VibeEasyError("auth.unavailable", { cause });
      }
      await result.body?.cancel();
      if (!result.ok) {
        if (result.status < 500)
          return c.json({ error: "Credentials or admission rejected" }, 401);
        throw new VibeEasyError("auth.unavailable", {
          cause: new Error("auth_session_mutation_failed"),
        });
      }
      const responseHeaders = new Headers({ "Cache-Control": "no-store" });
      copySetCookieHeaders(result, responseHeaders);
      return new Response(null, { status: 204, headers: responseHeaders });
    });
  }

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
