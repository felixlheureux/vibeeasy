import { createDb } from "@vibeeasy/db";
import { Hono } from "hono";
import { createAuth } from "./auth.js";
import type { Env } from "./env.js";
import { type AuthBindings, type AuthContext, createAuthPages } from "./pages.js";

export function createAuthApp() {
  const app = new Hono<AuthBindings>();

  app.get("/health", (c) => c.json({ status: "ok" }));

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
