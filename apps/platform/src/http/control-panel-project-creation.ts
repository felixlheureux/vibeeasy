import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { getQuotaPolicy } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { ProjectsService } from "../projects/service.js";
import type { AppBindings } from "./context.js";
import { createSessionVerifier } from "./session-verifier.js";

export function createControlPanelProjectCreation() {
  const app = new Hono<AppBindings>();
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/project-creation", async (c) => {
    // This private catalog uses human session authority, never bearer delegation.
    if (!c.req.header("Cookie") || c.req.header("Authorization"))
      throw new VibeEasyError("auth.required");
    const session = await createSessionVerifier(c.env).verify(c.req.raw);
    if (session.kind !== "authenticated")
      throw new VibeEasyError("auth.required");
    const catalog = await createDatabaseScope(c.env)((db) =>
      new ProjectsService(db, getQuotaPolicy(c.env).projects).creationCatalog(
        session.principal,
      ),
    );
    return c.json(catalog);
  });
  return app;
}
