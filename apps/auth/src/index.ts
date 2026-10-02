import { createDb } from "@vibeeasy/db";
import { CONTROL_PLANE_CONTRACT_VERSION } from "@vibeeasy/contracts";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createAuth } from "./auth.js";
import { createDashboardAuthPages } from "./dashboard-pages.js";
import type { Env } from "./env.js";
import {
  type AuthBindings,
  type AuthContext,
  createAuthPages,
} from "./pages.js";

export function createAuthApp() {
  const app = new Hono<AuthBindings>();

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

  // Root RFC 8414 OAuth authorization-server metadata forwarder
  app.get("/.well-known/oauth-authorization-server", async (c) => {
    const forwarded = new Request(
      new URL("/.well-known/oauth-authorization-server/api/auth", c.req.url),
      c.req.raw,
    );
    const db = createDb(c.env);
    try {
      return await createAuth(c.env, db).handler(forwarded);
    } finally {
      await db.$client.end();
    }
  });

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
  app.route("/", createDashboardAuthPages());

  return app;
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
