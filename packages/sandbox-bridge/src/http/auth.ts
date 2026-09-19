import type { MiddlewareHandler } from "hono";
import { BridgeError } from "./errors.js";

export function createAuthMiddleware(expectedSecret?: string, bypassDevAuth = false): MiddlewareHandler {
  return async (c, next) => {
    if (bypassDevAuth) {
      await next();
      return;
    }

    if (!expectedSecret || expectedSecret.trim() === "") {
      throw new BridgeError("INTERNAL_ERROR", "Bridge API secret is not configured", 500);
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
