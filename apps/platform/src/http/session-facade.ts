import {
  ControlPanelChangePasswordSchema,
  ControlPanelRevokeOtherSessionsSchema,
  ControlPanelSignUpSchema,
  MAX_SIGN_IN_REQUEST_BYTES,
  SessionSignInSchema,
  SessionSignOutSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { projectPrivateError, VibeEasyError } from "../errors.js";
import { boundedJson } from "./bounded-json.js";
import type { AppBindings } from "./context.js";

function securityCause(
  error: unknown,
  secrets: readonly string[],
  response?: Response,
): Error {
  const projected = projectPrivateError(error, secrets);
  const copies = new Map<number, Error>([[0, projected.exception]]);
  for (const node of projected.evidence.nodes) {
    const parent =
      node.parent === undefined ? undefined : copies.get(node.parent);
    const copy =
      node.id === 0
        ? projected.exception
        : node.relation === "cause"
          ? parent?.cause
          : parent instanceof AggregateError
            ? parent.errors[node.index ?? 0]
            : undefined;
    if (!(copy instanceof Error)) continue;
    copies.set(node.id, copy);
    if (node.fields) Object.assign(copy, node.fields);
  }
  if (response) Object.assign(projected.exception, { status: response.status });
  return projected.exception;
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
      const body = await boundedJson(
        c.req.raw,
        MAX_SIGN_IN_REQUEST_BYTES,
      ).catch(() => null);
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
      let result: Response | undefined;
      let phase = "auth.security_transport";
      try {
        result = c.env.AUTH
          ? await c.env.AUTH.fetch(request)
          : await fetch(request);
        phase = "auth.security_response_cleanup";
        await result.body?.cancel();
      } catch (cause) {
        // Select the useful graph and mask known credential bytes before handoff.
        const failure =
          result && ![200, 400, 401, 403].includes(result.status)
            ? new AggregateError(
                [
                  Object.assign(
                    new Error(
                      "Auth security mutation returned an unconfirmed response",
                    ),
                    { status: result.status },
                  ),
                  cause,
                ],
                "Auth security response and cleanup failed",
                { cause },
              )
            : cause;
        throw new VibeEasyError("auth.outcome_unknown", {
          cause: securityCause(
            failure,
            [
              cookie,
              ...Object.values(parsed.data).filter(
                (value): value is string => typeof value === "string",
              ),
            ],
            result,
          ),
          diagnostic: {
            provider: "better_auth",
            provider_operation: operation,
            phase,
          },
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
          cause: Object.assign(
            new Error(
              "Auth security mutation returned an unconfirmed response",
            ),
            { status: result.status },
          ),
          diagnostic: {
            provider: "better_auth",
            provider_operation: operation,
            phase: "auth.security_status",
          },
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
      const parsed = schema.safeParse(
        await boundedJson(c.req.raw, MAX_SIGN_IN_REQUEST_BYTES),
      );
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
