import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActor } from "../http/context.js";

export function createAppsHttp() {
  const app = new Hono<AppBindings>();

  app.post("/", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    if (
      !body ||
      typeof body !== "object" ||
      !("workspace_id" in body) ||
      typeof body.workspace_id !== "string" ||
      !("name" in body) ||
      typeof body.name !== "string"
    )
      throw new VibeEasyError("request.validation_failed");

    const resource = await withActor(c, (_db, service, actor) =>
      service.create(actor, {
        workspace_id: body.workspace_id as string,
        name: body.name as string,
        idempotency_key: c.req.header("Idempotency-Key") ?? "",
      }),
    );
    return c.json(resource, 201);
  });

  app.get("/", async (c) => {
    const workspaceId = c.req.query("workspace_id");
    if (!workspaceId) throw new VibeEasyError("request.validation_failed");

    const resources = await withActor(c, (_db, service, actor) =>
      service.list(actor, workspaceId),
    );
    return c.json({
      object: "list",
      data: resources,
      has_more: false,
      url: "/v1/apps",
    });
  });

  app.get("/:appId", async (c) => {
    const resource = await withActor(c, (_db, service, actor) =>
      service.get(actor, c.req.param("appId")),
    );
    return c.json(resource);
  });

  return app;
}
