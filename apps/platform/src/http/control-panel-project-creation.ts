import {
  ControlPanelCreateProjectInputSchema,
  MAX_PROJECT_CREATION_REQUEST_BYTES,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { getQuotaPolicy } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { ProjectsService } from "../projects/service.js";
import { boundedJson } from "./bounded-json.js";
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
  app.post("/projects", async (c) => {
    // Never let the general verifier use bearer authority, including mixed credentials.
    if (!c.req.header("Cookie") || c.req.header("Authorization"))
      throw new VibeEasyError("auth.required");
    if (
      c.req.header("Origin") !== new URL(c.req.url).origin ||
      ![undefined, "same-origin", "none"].includes(
        c.req.header("Sec-Fetch-Site"),
      )
    )
      return c.text("Forbidden", 403);
    const session = await createSessionVerifier(c.env).verify(c.req.raw);
    if (session.kind !== "authenticated")
      throw new VibeEasyError("auth.required");
    const parsed = ControlPanelCreateProjectInputSchema.safeParse(
      await boundedJson(c.req.raw, MAX_PROJECT_CREATION_REQUEST_BYTES).catch(
        () => null,
      ),
    );
    if (!parsed.success || new URL(c.req.url).search)
      throw new VibeEasyError("request.validation_failed");
    const project = await createDatabaseScope(c.env)((db) =>
      new ProjectsService(db, getQuotaPolicy(c.env).projects).create(
        session.principal,
        parsed.data,
      ),
    );
    return c.json(project, 201);
  });
  return app;
}
