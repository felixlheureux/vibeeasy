import {
  BrowserCloseInputSchema,
  BrowserInspectInputSchema,
  BrowserInspectResultSchema,
  BrowserInteractInputSchema,
  BrowserInteractResultSchema,
  BrowserOpenInputSchema,
  BrowserScreenshotInputSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { VibeEasyError } from "../errors.js";
import type { AppBindings, AppContext } from "../http/context.js";
import type { Principal } from "../principal.js";
import type { BrowserService } from "./service.js";

export function createBrowserHttp(
  withBrowser: <T>(
    c: AppContext,
    action: (service: BrowserService, principal: Principal) => Promise<T>,
  ) => Promise<T>,
) {
  const app = new Hono<AppBindings>();
  app.post("/:projectId/browser/screenshot", async (c) => {
    const body: unknown = await c.req.json().catch(() => ({}));
    const parsed = BrowserScreenshotInputSchema.safeParse({
      ...(body && typeof body === "object" && !Array.isArray(body) ? body : {}),
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const result = await withBrowser(c, (service, actor) =>
      service.screenshot(actor, parsed.data),
    );
    return new Response(result.bytes as BodyInit, {
      headers: {
        "Content-Type": result.mime_type,
        "Cache-Control": "no-store",
        "X-Image-Width": String(result.width),
        "X-Image-Height": String(result.height),
      },
    });
  });
  app.get("/:projectId/browser/inspect", async (c) => {
    const parsed = BrowserInspectInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      cursor: c.req.query("cursor"),
      max_events:
        c.req.query("max_events") === undefined
          ? undefined
          : Number(c.req.query("max_events")),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return c.json(
      BrowserInspectResultSchema.parse(
        await withBrowser(c, (service, actor) =>
          service.inspect(
            actor,
            parsed.data.project_id,
            parsed.data.cursor,
            parsed.data.max_events,
          ),
        ),
      ),
    );
  });
  app.post("/:projectId/browser/open", async (c) => {
    const parsed = BrowserOpenInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return c.json(
      await withBrowser(c, (service, actor) =>
        service.open(actor, parsed.data.project_id),
      ),
    );
  });
  app.post("/:projectId/browser/close", async (c) => {
    const parsed = BrowserCloseInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return c.json(
      await withBrowser(c, (service, actor) =>
        service.close(actor, parsed.data.project_id),
      ),
    );
  });
  app.post("/:projectId/browser/interact", async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = BrowserInteractInputSchema.safeParse({
      ...(body && typeof body === "object" && !Array.isArray(body) ? body : {}),
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return c.json(
      BrowserInteractResultSchema.parse(
        await withBrowser(c, (service, actor) =>
          service.interact(actor, parsed.data.project_id, parsed.data.action),
        ),
      ),
    );
  });
  return app;
}
