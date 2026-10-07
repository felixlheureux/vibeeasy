import { Hono } from "hono";
import type { AppBindings } from "./context.js";
import { createSessionVerifier } from "./session-verifier.js";

export function createControlPanelAccount() {
  const app = new Hono<AppBindings>();
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/account", async (c) => {
    const account = await createSessionVerifier(c.env).readAccount(c.req.raw);
    return c.json(account);
  });
  return app;
}
