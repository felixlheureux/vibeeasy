import type { Context } from "hono";
import { logger } from "../platform/logging.js";

export class BridgeError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "BridgeError";
  }
}

export function handleHttpError(err: unknown, c: Context): Response {
  if (err instanceof BridgeError) {
    logger.warn("Bridge request failed", { code: err.code, message: err.message, status: err.status });
    return c.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      err.status as any
    );
  }

  const message = err instanceof Error ? err.message : String(err);
  logger.error("Unhandled bridge server error", err);
  return c.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message,
      },
    },
    500
  );
}
