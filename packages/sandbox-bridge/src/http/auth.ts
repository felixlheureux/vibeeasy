import type { MiddlewareHandler } from "hono";
import { BridgeError } from "./errors.js";

export function createAuthMiddleware(expectedSecret?: string): MiddlewareHandler {
  return async (c, next) => {
    // If no secret configured (e.g. local dev / test), allow through
    if (!expectedSecret) {
      await next();
      return;
    }

    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new BridgeError("UNAUTHORIZED", "Missing or invalid Authorization header", 401);
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (token !== expectedSecret) {
      throw new BridgeError("UNAUTHORIZED", "Invalid API secret", 401);
    }

    await next();
  };
}
