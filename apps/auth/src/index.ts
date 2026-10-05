import { CONTROL_PLANE_CONTRACT_VERSION } from "@vibeeasy/contracts";
import { createDb } from "@vibeeasy/db";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createAuth } from "./auth.js";
import { createOAuthAuthorizationServer } from "./oauth.js";
import {
  type AuthBindings,
  type AuthContext,
  createAuthPages,
} from "./pages.js";
import { uiAssets } from "./ui-assets.gen.js";

export function createAuthApp() {
  const app = new Hono<AuthBindings>();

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
    const db = createDb(c.env);
    try {
      await db.execute(sql`SELECT 1`);
      return c.json({
        status: "ready",
        service: "auth",
        environment: c.env.VIBEEASY_ENVIRONMENT || "local",
        release: c.env.VIBEEASY_RELEASE || "local",
        contract_version: CONTROL_PLANE_CONTRACT_VERSION,
      });
    } catch {
      return c.json(
        {
          status: "unhealthy",
          service: "auth",
          environment: c.env.VIBEEASY_ENVIRONMENT || "local",
          release: c.env.VIBEEASY_RELEASE || "local",
        },
        503,
      );
    } finally {
      await db.$client.end();
    }
  });

  // Auth Worker is not the MCP protected resource
  app.all("/.well-known/oauth-protected-resource*", (c) =>
    c.text("Not Found", 404),
  );

  // Protocol-owned endpoints bypass Better Auth; /authorize is handled by the pages below.
  app.all("/.well-known/oauth-authorization-server", oauthHandler);
  app.all("/oauth/*", oauthHandler);

  // Root OpenID Connect configuration forwarder
  app.get("/.well-known/openid-configuration", async (c) => {
    const forwarded = new Request(
      new URL("/api/auth/.well-known/openid-configuration", c.req.url),
      c.req.raw,
    );
    const db = createDb(c.env);
    try {
      return await createAuth(c.env, db).handler(forwarded);
    } finally {
      await db.$client.end();
    }
  });

  // Root RFC 7591 OAuth registration endpoint forwarder
  app.all("/oauth2/register", async (c) => {
    const forwarded = new Request(
      new URL("/api/auth/oauth2/register", c.req.url),
      c.req.raw,
    );
    const db = createDb(c.env);
    try {
      return await createAuth(c.env, db).handler(forwarded);
    } finally {
      await db.$client.end();
    }
  });

  app.all("/api/auth/*", authHandler);
  app.all("/.well-known/*", authHandler);
  app.route("/", createAuthPages());

  return app;
}

async function oauthHandler(c: AuthContext) {
  return createOAuthAuthorizationServer(c.env).fetch(
    c.req.raw,
    c.env,
    // Hono exposes a smaller context type; the Worker supplies the generated full context.
    c.executionCtx as ExecutionContext,
  );
}

async function authHandler(c: AuthContext) {
  const db = createDb(c.env);
  try {
    return await createAuth(c.env, db).handler(c.req.raw);
  } finally {
    await db.$client.end();
  }
}

const app = createAuthApp();
export default app;
