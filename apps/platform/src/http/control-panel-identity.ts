import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, resolvePrincipal } from "./context.js";

export function createControlPanelIdentity() {
  const app = new Hono<AppBindings>();
  app.get("/identity", async (c) => {
    const principal = await resolvePrincipal(c);
    if (!principal?.userId) throw new VibeEasyError("auth.required");
    return c.json({ authenticated: true as const }, 200, {
      "Cache-Control": "no-store",
    });
  });
  return app;
}
