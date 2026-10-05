import { WorkerEntrypoint } from "cloudflare:workers";
import type { Env } from "./env.js";
import app from "./index.js";
import { createOAuthAuthorizationServer } from "./oauth.js";

/** Private token validation RPC; human HTTP sessions retain the existing router. */
export default class AuthWorker extends WorkerEntrypoint<Env> {
  fetch(request: Request) {
    return app.fetch(request, this.env, this.ctx);
  }

  validateToken(resource: string, token: string) {
    return createOAuthAuthorizationServer(this.env).validateToken<{
      userId: string;
    }>(resource, token, this.env);
  }
}
