import { createDb } from "@vibeeasy/db";
import { CONTROL_PLANE_CONTRACT_VERSION } from "@vibeeasy/protocol";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createAuth } from "./auth.js";
import type { Env } from "./env.js";
import { type AuthBindings, type AuthContext, createAuthPages } from "./pages.js";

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

  app.all("/api/auth/*", authHandler);
  app.all("/.well-known/*", authHandler);
  app.route("/", createAuthPages());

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
