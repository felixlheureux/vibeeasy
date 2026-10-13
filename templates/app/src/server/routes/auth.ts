import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PUBLIC_SIGNUP_ENABLED } from "../../shared/auth-policy";
import { AUTH_REQUEST_BODY_BYTES } from "../../shared/contracts/auth";
import { createAuth } from "../auth";
import type { AppEnv } from "../env";
import { appErrorHandler } from "../errors";

export const authRoutes = new Hono<AppEnv>();
authRoutes.onError(appErrorHandler);
authRoutes.use("*", (c, next) => {
  c.header("Cache-Control", "no-store");
  return next();
});
authRoutes.use(
  "*",
  bodyLimit({
    maxSize: AUTH_REQUEST_BODY_BYTES,
    onError: (c) => c.json({ error: { code: "invalid_input" } }, 413),
  }),
);
// Retired privileged endpoints stay unavailable under the wildcard auth mount.
authRoutes.all("/admin/*", (c) =>
  c.json({ error: { code: "not_found" } }, 404),
);
authRoutes.all("/*", async (c) => {
  const response = await createAuth(c.env, c.req.raw).handler(c.req.raw);
  if (response.ok) return response;
  await response.body?.cancel();
  const code =
    response.status === 429
      ? "rate_limited"
      : response.status >= 500
        ? "server_error"
        : !PUBLIC_SIGNUP_ENABLED && c.req.path.endsWith("/sign-up/email")
          ? "signup_closed"
          : "auth_failed";
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  const retryAfter = response.headers.get("X-Retry-After");
  if (response.status === 429 && retryAfter)
    headers.set("Retry-After", retryAfter);
  return new Response(JSON.stringify({ error: { code } }), {
    status: response.status,
    headers,
  });
});
