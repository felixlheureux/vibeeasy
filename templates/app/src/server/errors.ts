import type { ErrorHandler } from "hono";
import type { AppEnv } from "./env";

// One safe response for unexpected errors at all Hono composition boundaries.
export const appErrorHandler: ErrorHandler<AppEnv> = (_error, c) =>
  c.json({ error: { code: "server_error" } }, 500);
