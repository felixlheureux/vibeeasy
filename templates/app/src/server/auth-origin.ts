import { DEV_SERVER_PORT, LOCAL_APP_ORIGIN } from "../shared/development-app";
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
    (development && env.VIBEEASY_APP_LOCAL_ORIGIN !== LOCAL_APP_ORIGIN) ||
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

  let origin: string;
  if (
    url.origin === canonical.origin ||
    (development && url.origin === LOCAL_APP_ORIGIN)
  ) {
    // Pinned Vite adds x-forwarded-host even for a direct local request.
    // Corroborating hints are allowed; they cannot change the admitted URL.
    if (
      (forwardedHost !== null && forwardedHost !== url.host) ||
      (forwardedProto !== null && forwardedProto !== url.protocol.slice(0, -1))
    )
      throw new AuthOriginError();
    origin = url.origin;
  } else {
    // The existing preview ingress replaces both headers and uses localhost
    // transport. Vite may construct an HTTPS URL from the forwarded protocol.
    if (
      !development ||
      url.host !== `localhost:${DEV_SERVER_PORT}` ||
      forwardedHost !== canonical.host ||
      forwardedProto !== canonical.protocol.slice(0, -1)
    )
      throw new AuthOriginError();
    origin = canonical.origin;
  }
  // Keep each browser's auth, callbacks and protected-data requests same-origin.
  const suppliedOrigin = request.headers.get("origin");
  if (suppliedOrigin !== null && suppliedOrigin !== origin)
    throw new AuthOriginError();
  return origin;
}
