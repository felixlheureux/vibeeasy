import {
  CreateAppInputSchema,
  InspectAppInputSchema,
  ListAppsInputSchema,
  SearchAppsInputSchema,
} from "@vibeeasy/protocol";
import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActor } from "../http/context.js";

export function createAppsHttp() {
  const app = new Hono<AppBindings>();

  app.post("/", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const key = c.req.header("Idempotency-Key");
    const parsed = CreateAppInputSchema.safeParse(
      typeof body === "object" && body !== null
        ? {
            ...body,
            idempotency_key:
              (body as { idempotency_key?: string }).idempotency_key ??
              key ??
              undefined,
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
    const q = c.req.query("q") ?? c.req.query("query");
    const cursor = c.req.query("cursor");
    const limitParam = c.req.query("limit");
    let limit: number | undefined;
    if (limitParam !== undefined) {
      const parsedLimit = Number(limitParam);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        throw new VibeEasyError("request.validation_failed");
      }
      limit = parsedLimit;
    }
    const includeArchivedParam = c.req.query("include_archived");
    const include_archived =
      includeArchivedParam === "true"
        ? true
        : includeArchivedParam === "false"
          ? false
          : includeArchivedParam !== undefined
            ? (() => {
                throw new VibeEasyError("request.validation_failed");
              })()
            : undefined;

    if (q !== undefined) {
      const parsed = SearchAppsInputSchema.safeParse({
        query: q,
        cursor: cursor || undefined,
        limit,
        include_archived,
      });
      if (!parsed.success) {
        throw new VibeEasyError("request.validation_failed");
      }

      const result = await withActor(c, (_db, service, actor) =>
        service.search(actor, {
          query: parsed.data.query,
          cursor: parsed.data.cursor,
          limit: parsed.data.limit,
          includeArchived: parsed.data.include_archived,
        }),
      );
      return c.json({
        object: "list",
        data: result.apps,
        next_cursor: result.next_cursor,
        has_more: result.has_more,
        url: "/v1/apps",
      });
    }

    const parsed = ListAppsInputSchema.safeParse({
      cursor: cursor || undefined,
      limit,
      include_archived,
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const result = await withActor(c, (_db, service, actor) =>
      service.list(actor, {
        cursor: parsed.data.cursor,
        limit: parsed.data.limit,
        includeArchived: parsed.data.include_archived,
      }),
    );
    return c.json({
      object: "list",
      data: result.apps,
      next_cursor: result.next_cursor,
      has_more: result.has_more,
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
