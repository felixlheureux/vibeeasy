import {
  ArchiveProjectInputSchema,
  CreateProjectInputSchema,
  EnableProjectDatabaseInputSchema,
  InspectProjectInputSchema,
  ListProjectsInputSchema,
  RenameProjectInputSchema,
  ReopenProjectInputSchema,
  SearchProjectsInputSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActor } from "../http/context.js";

export function createProjectsHttp() {
  const app = new Hono<AppBindings>();

  app.post("/", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const key = c.req.header("Idempotency-Key");
    const parsed = CreateProjectInputSchema.safeParse(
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
      const unknownKeys = parsed.error.issues.find(
        (issue) =>
          issue.code === "unrecognized_keys" &&
          issue.keys.includes("workspace_id"),
      );
      throw new VibeEasyError("request.validation_failed", {
        ...(unknownKeys ? { details: { fields: ["workspace_id"] } } : {}),
      });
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
      const parsed = SearchProjectsInputSchema.safeParse({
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
        data: result.projects,
        next_cursor: result.next_cursor,
        has_more: result.has_more,
        url: "/v1/projects",
      });
    }

    const parsed = ListProjectsInputSchema.safeParse({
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
      data: result.projects,
      next_cursor: result.next_cursor,
      has_more: result.has_more,
      url: "/v1/projects",
    });
  });

  app.get("/:projectId", async (c) => {
    const parsed = InspectProjectInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.get(actor, parsed.data.project_id),
    );
    return c.json(resource);
  });

  app.post(
    "/:projectId/database/enable",
    bodyLimit({
      // Small framing allowance for this selector-only operation; no product options.
      maxSize: 1024,
      onError: () => {
        throw new VibeEasyError("request.validation_failed");
      },
    }),
    async (c) => {
      // The path owns identity; reject options, approval fields and alternate selectors.
      const raw = await c.req.text();
      let body: unknown = {};
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          throw new VibeEasyError("request.validation_failed");
        }
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        throw new VibeEasyError("request.validation_failed");
      }
      const parsed = EnableProjectDatabaseInputSchema.safeParse({
        ...body,
        project_id: c.req.param("projectId"),
      });
      if (!parsed.success || "project_id" in body) {
        throw new VibeEasyError("request.validation_failed");
      }
      const resource = await withActor(c, (_db, service, actor) =>
        service.enableDatabase(actor, parsed.data.project_id),
      );
      return c.json(resource);
    },
  );

  const handleRename = async (c: import("hono").Context<AppBindings>) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = RenameProjectInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      ...(typeof body === "object" && body !== null ? body : {}),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.rename(actor, parsed.data.project_id, { name: parsed.data.name }),
    );
    return c.json(resource);
  };

  app.patch("/:projectId", handleRename);
  app.post("/:projectId/rename", handleRename);

  app.post("/:projectId/archive", async (c) => {
    const parsed = ArchiveProjectInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.archive(actor, parsed.data.project_id),
    );
    return c.json(resource);
  });

  app.post("/:projectId/reopen", async (c) => {
    const parsed = ReopenProjectInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) {
      throw new VibeEasyError("request.validation_failed");
    }

    const resource = await withActor(c, (_db, service, actor) =>
      service.reopen(actor, parsed.data.project_id),
    );
    return c.json(resource);
  });

  return app;
}
