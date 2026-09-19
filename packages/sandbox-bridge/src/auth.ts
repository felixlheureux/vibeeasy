import { UnauthorizedError } from "./types.js";

/**
 * Authenticates an incoming control plane request against the expected Bearer token.
 * 
 * Rules:
 * 1. Fails closed if expectedToken is empty, unless explicit allowInsecureTestAuth is "true".
 * 2. Compares token lengths first to avoid crypto.subtle.timingSafeEqual throwing an exception.
 * 3. Uses crypto.subtle.timingSafeEqual on byte buffers to protect against timing attacks.
 */
export function authenticateBearer(
  authHeader: string | null | undefined,
  expectedToken: string | undefined,
  allowInsecureTestAuth?: string
): void {
  // If no token is configured in environment:
  if (!expectedToken) {
    if (allowInsecureTestAuth === "true") {
      return; // explicitly allowed in test/dev harness only
    }
    // Fail closed in all other circumstances
    throw new UnauthorizedError("bridge authentication secret not configured");
  }

  if (!authHeader) {
    throw new UnauthorizedError("missing authorization header");
  }

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    throw new UnauthorizedError("invalid authorization scheme");
  }

  const providedToken = parts[1];

  const enc = new TextEncoder();
  const providedBytes = enc.encode(providedToken);
  const expectedBytes = enc.encode(expectedToken);

  // Length check prevents timingSafeEqual from throwing an error on buffer mismatch
  if (providedBytes.byteLength !== expectedBytes.byteLength) {
    throw new UnauthorizedError("invalid bearer token");
  }

  const isValid = crypto.subtle.timingSafeEqual(providedBytes, expectedBytes);
  if (!isValid) {
    throw new UnauthorizedError("invalid bearer token");
  }
}
