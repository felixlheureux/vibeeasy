import {
  InspectDeploymentInputSchema,
  InspectProductionInputSchema,
  ListDeploymentsInputSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActorIdentity } from "../http/context.js";
import { createScopedDeploymentService } from "./scoped-service.js";

export function createDeploymentsHttp() {
  const app = new Hono<AppBindings>();
  for (const action of ["retry", "cancel"] as const) {
    app.post(`/:projectId/deployments/:deploymentId/${action}`, async (c) => {
      // Bodyless controls accept only resource selectors, never step/rollback plumbing.
      if (c.req.raw.body) {
        const reader = c.req.raw.body.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value.byteLength)
              throw new VibeEasyError("request.validation_failed");
          }
        } finally {
          await reader.cancel();
          reader.releaseLock();
        }
      }
      const parsed = InspectDeploymentInputSchema.safeParse({
        project_id: c.req.param("projectId"),
        deployment_id: c.req.param("deploymentId"),
      });
      if (!parsed.success) throw new VibeEasyError("request.validation_failed");
      const result = await withActorIdentity(c, (actor) =>
        createScopedDeploymentService(
          createDatabaseScope(c.env),
          c.env.VIBEEASY_APPS_DOMAIN,
          c.env,
          c.get("telemetry"),
        )[action](actor, parsed.data.project_id, parsed.data.deployment_id),
      );
      return c.json(result);
    });
  }
  app.get("/:projectId/production", async (c) => {
    const parsed = InspectProductionInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const result = await withActorIdentity(c, (actor) =>
      createScopedDeploymentService(
        createDatabaseScope(c.env),
        c.env.VIBEEASY_APPS_DOMAIN,
      ).production(actor, parsed.data.project_id),
    );
    return c.json(result);
  });
  app.get("/:projectId/deployments", async (c) => {
    const parsed = ListDeploymentsInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      cursor: c.req.query("cursor"),
      limit:
        c.req.query("limit") === undefined
          ? undefined
          : Number(c.req.query("limit")),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const result = await withActorIdentity(c, (actor) =>
      createScopedDeploymentService(createDatabaseScope(c.env)).history(
        actor,
        parsed.data,
      ),
    );
    return c.json(result);
  });
  app.get("/:projectId/deployments/:deploymentId", async (c) => {
    const parsed = InspectDeploymentInputSchema.safeParse({
      project_id: c.req.param("projectId"),
      deployment_id: c.req.param("deploymentId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const result = await withActorIdentity(c, (actor) =>
      createScopedDeploymentService(createDatabaseScope(c.env)).inspect(
        actor,
        parsed.data.project_id,
        parsed.data.deployment_id,
      ),
    );
    return c.json(result);
  });
  return app;
}
