import { LOCAL_APP_ORIGIN } from "../shared/development-app";
import type { AppBindings } from "./env";

export class AuthOriginError extends Error {}

/** Exact admission before auth/session lookup; headers never expand the allowlist. */
export function applicationAuthOrigin(
  env: AppBindings,
  request: Request,
): string {
  const canonical = new URL(env.VIBEEASY_APP_ORIGIN);
  const development = env.VIBEEASY_APP_LOCAL_ORIGIN !== undefined;
  if (
    canonical.origin !== env.VIBEEASY_APP_ORIGIN ||
    canonical.username ||
    canonical.password ||
    (development &&
      (env.VIBEEASY_APP_LOCAL_ORIGIN !== LOCAL_APP_ORIGIN ||
        canonical.origin !== LOCAL_APP_ORIGIN)) ||
    (canonical.protocol !== "https:" &&
      !(development && canonical.origin === LOCAL_APP_ORIGIN)) ||
    (!development &&
      (canonical.hostname === "localhost" ||
        canonical.hostname.endsWith(".localhost") ||
        canonical.hostname.startsWith("127.") ||
        canonical.hostname === "[::1]"))
  )
    throw new Error("Application authentication is not configured.");

  const url = new URL(request.url);
  const host = request.headers.get("host");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if ((host !== null && host !== url.host) || request.headers.has("forwarded"))
    throw new AuthOriginError();

  if (
    url.origin !== canonical.origin ||
    (forwardedHost !== null && forwardedHost !== url.host) ||
    (forwardedProto !== null && forwardedProto !== url.protocol.slice(0, -1))
  )
    throw new AuthOriginError();
  const origin = canonical.origin;
  // Keep each browser's auth, callbacks and protected-data requests same-origin.
  const suppliedOrigin = request.headers.get("origin");
  if (suppliedOrigin !== null && suppliedOrigin !== origin)
    throw new AuthOriginError();
  return origin;
}
