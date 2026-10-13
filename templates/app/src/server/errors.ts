import type { ErrorHandler } from "hono";
import { AuthOriginError } from "./auth-origin";
import type { AppEnv } from "./env";

// One safe response for unexpected errors at all Hono composition boundaries.
export const appErrorHandler: ErrorHandler<AppEnv> = (error, c) =>
  error instanceof AuthOriginError
    ? c.json({ error: { code: "auth_failed" } }, 403)
    : c.json({ error: { code: "server_error" } }, 500);
