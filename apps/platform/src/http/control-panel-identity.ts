import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, resolvePrincipal } from "./context.js";

export function createControlPanelIdentity() {
  const app = new Hono<AppBindings>();
  app.get("/identity", async (c) => {
    const principal = await resolvePrincipal(c);
    if (!principal?.userId) throw new VibeEasyError("auth.required");
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        `vibeeasy-dashboard-account\0${principal.userId}`,
      ),
    );
    const accountScope = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return c.json({ authenticated: true as const, accountScope }, 200, {
      "Cache-Control": "no-store",
    });
  });
  return app;
}
