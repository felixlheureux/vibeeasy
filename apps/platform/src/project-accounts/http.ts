import {
  MAX_PROJECT_ACCOUNT_REQUEST_BYTES,
  ProjectAccountCreateSchema,
  ProjectAccountOperationSchema,
  ProjectAccountResetSchema,
  ProjectAccountStatusSchema,
  ProjectAccountTargetSchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { VibeEasyError } from "../errors.js";
import type { AppBindings, AppContext } from "../http/context.js";
import { createSessionVerifier } from "../http/session-verifier.js";
import { createProjectAccountsService } from "./composition.js";
import type { ProjectAccountsService } from "./service.js";

export function createProjectAccountsHttp(
  service: (c: AppContext) => ProjectAccountsService = (c) =>
    createProjectAccountsService(c.env, c.req.raw.signal, (pending) =>
      c.executionCtx.waitUntil(pending),
    ),
) {
  const app = new Hono<AppBindings>();
  const path = "/projects/:projectId/accounts/:target";
  app.use(`${path}/*`, async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.use(path, async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });
  const authorized = async (c: AppContext) => {
    const target = ProjectAccountTargetSchema.safeParse(c.req.param("target"));
    const publicId = c.req.param("projectId") ?? "";
    try {
      parseProjectId(publicId);
    } catch {
      throw new VibeEasyError("request.invalid_id");
    }
    if (!target.success) throw new VibeEasyError("request.validation_failed");
    const url = new URL(c.req.url);
    // This private route admits canonical selectors, not percent-encoded aliases.
    if (url.search || url.pathname.includes("%"))
      throw new VibeEasyError("request.validation_failed");
    const origin = c.req.header("Origin");
    const dashboard = c.env.DASHBOARD_URL
      ? new URL(c.env.DASHBOARD_URL).origin
      : null;
    const site = c.req.header("Sec-Fetch-Site");
    if (
      (origin && origin !== dashboard) ||
      (c.req.method === "POST" && (!origin || !dashboard)) ||
      (site && site !== "same-origin" && site !== "none")
    )
      throw new VibeEasyError("auth.insufficient_scope");
    // Ignore ambient MCP principals and Authorization. Auth independently verifies
    // the host-only human session through its established private boundary.
    const cookie = c.req.header("Cookie");
    if (!cookie) throw new VibeEasyError("auth.required");
    const result = await createSessionVerifier(c.env).verify(
      new Request(c.req.url, { headers: { Cookie: cookie } }),
    );
    if (result.kind !== "authenticated")
      throw new VibeEasyError("auth.required");
    return { actor: result.principal, publicId, target: target.data };
  };
  app.get(path, async (c) => {
    const { actor, publicId, target } = await authorized(c);
    const status = await service(c).inspect(actor, publicId, target);
    return c.json(ProjectAccountStatusSchema.parse(status));
  });
  for (const operation of ["first-user", "reset-password"] as const) {
    app.post(
      `${path}/${operation}`,
      bodyLimit({
        maxSize: MAX_PROJECT_ACCOUNT_REQUEST_BYTES,
        onError: () => {
          throw new VibeEasyError("request.validation_failed");
        },
      }),
      async (c) => {
        const { actor, publicId, target } = await authorized(c);
        if (
          !c.req.header("Content-Type")?.match(/^application\/json(?:\s*;|$)/i)
        )
          throw new VibeEasyError("request.validation_failed");
        const body = await c.req.json().catch(() => null);
        const parsed = (
          operation === "first-user"
            ? ProjectAccountCreateSchema
            : ProjectAccountResetSchema
        ).safeParse(body);
        if (!parsed.success)
          throw new VibeEasyError("request.validation_failed");
        const result =
          operation === "first-user"
            ? await service(c).create(actor, publicId, target, parsed.data)
            : await service(c).reset(actor, publicId, target, parsed.data);
        return c.json(ProjectAccountOperationSchema.parse(result));
      },
    );
  }
  return app;
}
