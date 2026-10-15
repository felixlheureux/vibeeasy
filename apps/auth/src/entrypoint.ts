import { WorkerEntrypoint } from "cloudflare:workers";
import { authDiagnosticException } from "./diagnostics.js";
import type { Env } from "./env.js";
import app from "./index.js";
import { createOAuthAuthorizationServer } from "./oauth.js";
import { authDefectCapture } from "./sentry.js";

/** Private token validation RPC; human HTTP sessions retain the existing router. */
export default class AuthWorker extends WorkerEntrypoint<Env> {
  async fetch(request: Request) {
    try {
      return await app.fetch(request, this.env, this.ctx);
    } catch (error) {
      try {
        authDefectCapture(this.env, this.ctx)(error, {
          error_code: "internal.unexpected",
        });
      } catch {
        /* Preserve the original escaping failure. */
      }
      throw error;
    }
  }

  async validateToken(resource: string, token: string) {
    try {
      return await createOAuthAuthorizationServer(this.env).validateToken<{
        userId: string;
      }>(resource, token, this.env);
    } catch (error) {
      // Enhanced RPC serialization carries this small receipt, not a custom prototype.
      // Capture source frames here; the caller owns failures that never reach Auth.
      const safe = authDiagnosticException(error, [token]);
      const errorId = crypto.randomUUID();
      let scheduled = false;
      const providerCode = Object.getOwnPropertyDescriptor(safe, "code")?.value;
      try {
        scheduled = authDefectCapture(this.env, this.ctx)(safe, {
          error_code: "internal.unexpected",
          error_id: errorId,
          phase: "auth.oauth.validate_token",
          provider_operation: "oauth.validate_token",
          ...(typeof providerCode === "string" ||
          typeof providerCode === "number"
            ? { provider_code: String(providerCode) }
            : {}),
        });
      } catch {
        /* Caller remains accountable if source enqueue failed. */
      }
      Object.assign(safe, {
        phase: "auth.oauth.validate_token",
        authOrigin: {
          version: 1,
          error_id: errorId,
          delivery: scheduled ? "scheduled" : "not_scheduled",
        },
      });
      throw safe;
    }
  }
}
