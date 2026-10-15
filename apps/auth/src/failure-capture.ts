import { isAPIError } from "better-auth/api";
import { authDiagnosticException } from "./diagnostics.js";
import { authDefectCapture } from "./sentry.js";

export type AuthFailureCapture = (
  error: unknown,
  fields: Record<string, unknown>,
  secrets?: readonly string[],
) => void;

/** One request-owned capture shared by lifecycle, framework and Hono boundaries. */
export function createAuthFailureCapture(
  env: Parameters<typeof authDefectCapture>[0],
  lifetime?: Parameters<typeof authDefectCapture>[1],
): AuthFailureCapture {
  const capture = authDefectCapture(env, lifetime);
  const reported = new WeakSet<object>();
  const requestId = crypto.randomUUID();
  return (error, fields, secrets = []) => {
    if (isAPIError(error) && error.statusCode < 500) return;
    if (typeof error === "object" && error !== null) {
      if (reported.has(error)) return;
      reported.add(error);
    }
    const safe = authDiagnosticException(error, secrets);
    const context = {
      error_code: "internal.unexpected",
      request_id: requestId,
      ...fields,
    };
    try {
      console.error(safe);
    } catch {
      /* The independent defect sink must still be attempted. */
    }
    try {
      capture(safe, context);
    } catch {
      /* Diagnostics cannot change admission or a committed identity mutation. */
    }
  };
}
