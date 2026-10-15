import { CONTROL_PLANE_CONTRACT_VERSION } from "@vibeeasy/contracts";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { createAuth } from "./auth.js";
import { withAuthDatabase } from "./database-scope.js";
import { createAuthFailureCapture } from "./failure-capture.js";
import { createOAuthAuthorizationServer } from "./oauth.js";
import {
  type AuthBindings,
  type AuthContext,
  createAuthPages,
} from "./pages.js";
import { uiAssets } from "./ui-assets.gen.js";

export function createAuthApp() {
  const app = new Hono<AuthBindings>();
  app.use("*", async (c, next) => {
    let lifetime: Pick<ExecutionContext, "waitUntil"> | undefined;
    try {
      lifetime = c.executionCtx;
    } catch {
      /* Non-Worker local callers have no delivery lifetime. */
    }
    c.set("captureAuthFailure", createAuthFailureCapture(c.env, lifetime));
    await next();
  });
  app.onError((error, c) => {
    // Hono's existing HTTPException behavior is preserved; expected auth/validation responses stay quiet.
    if (!(error instanceof HTTPException && error.status < 500)) {
      c.get("captureAuthFailure")(error, { phase: "auth.http" });
    }
    if (error instanceof HTTPException) {
      const response = error.getResponse();
      return c.newResponse(response.body, response);
    }
    return c.text("Internal Server Error", 500);
  });

  app.get("*", async (c, next) => {
    const asset = uiAssets[new URL(c.req.url).pathname];
    if (!asset) return next();
    return new Response(
      Uint8Array.from(atob(asset.base64), (character) =>
        character.charCodeAt(0),
      ),
      {
        headers: {
          "Content-Type": asset.type,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  });

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.get("/ready", async (c) => {
    try {
      await withAuthDatabase(c.env, c.get("captureAuthFailure"), async (db) => {
        await db.execute(sql`SELECT 1`);
      });
      return c.json({
        status: "ready",
        service: "auth",
        environment: c.env.VIBEEASY_ENVIRONMENT || "local",
        release: c.env.VIBEEASY_RELEASE || "local",
        contract_version: CONTROL_PLANE_CONTRACT_VERSION,
      });
    } catch (error) {
      c.get("captureAuthFailure")(error, { phase: "auth.readiness" });
      return c.json(
        {
          status: "unhealthy",
          service: "auth",
          environment: c.env.VIBEEASY_ENVIRONMENT || "local",
          release: c.env.VIBEEASY_RELEASE || "local",
        },
        503,
      );
    }
  });

  // Auth Worker is not the MCP protected resource
  app.all("/.well-known/oauth-protected-resource*", (c) =>
    c.text("Not Found", 404),
  );

  // Protocol-owned endpoints bypass Better Auth; /authorize is handled by the pages below.
  app.all("/.well-known/oauth-authorization-server", oauthHandler);
  app.all("/oauth/*", oauthHandler);

  app.all("/api/auth/*", authHandler);
  app.route("/", createAuthPages());

  return app;
}

async function oauthHandler(c: AuthContext) {
  return createOAuthAuthorizationServer(
    c.env,
    c.get("captureAuthFailure"),
  ).fetch(
    c.req.raw,
    c.env,
    // Hono exposes a smaller context type; the Worker supplies the generated full context.
    c.executionCtx as ExecutionContext,
  );
}

async function authHandler(c: AuthContext) {
  return withAuthDatabase(
    c.env,
    c.get("captureAuthFailure"),
    async (db, captureFailure) =>
      createAuth(c.env, db, { captureFailure }).handler(c.req.raw),
  );
}

const app = createAuthApp();
export default app;
