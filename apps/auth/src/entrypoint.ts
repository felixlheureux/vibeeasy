import { WorkerEntrypoint } from "cloudflare:workers";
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
        authDefectCapture(this.env, this.ctx)(
          error instanceof Error ? error : new Error("Non-Error Auth failure"),
          { error_code: "internal.unexpected" },
        );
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
      try {
        if (error instanceof Error)
          authDefectCapture(this.env, this.ctx)(error, {
            error_code: "internal.unexpected",
          });
      } catch {
        /* Preserve RPC failure. */
      }
      throw error;
    }
  }
}
