import {
  CreateAppInputSchema,
  InspectAppInputSchema,
  ListAppsInputSchema,
} from "@vibeeasy/protocol";
import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActor } from "../http/context.js";

export function createAppsHttp() {
  const app = new Hono<AppBindings>();

  app.post("/", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const key = c.req.header("Idempotency-Key") ?? "";
    const parsed = CreateAppInputSchema.safeParse(
      typeof body === "object" && body !== null
        ? {
            ...body,
            idempotency_key:
              (body as { idempotency_key?: string }).idempotency_key ?? key,
          }
        : null,
    );
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.create(actor, parsed.data),
    );
    return c.json(resource, 201);
  });

  app.get("/", async (c) => {
    const parsed = ListAppsInputSchema.safeParse({
      workspace_id: c.req.query("workspace_id"),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resources = await withActor(c, (_db, service, actor) =>
      service.list(actor, parsed.data.workspace_id),
    );
    return c.json({
      object: "list",
      data: resources,
      has_more: false,
      url: "/v1/apps",
    });
  });

  app.get("/:appId", async (c) => {
    const parsed = InspectAppInputSchema.safeParse({
      app_id: c.req.param("appId"),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.get(actor, parsed.data.app_id),
    );
    return c.json(resource);
  });

  return app;
}
