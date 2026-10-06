import {
  InspectDeploymentInputSchema,
  InspectProductionInputSchema,
  ListDeploymentsInputSchema,
} from "@vibeeasy/contracts";
import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import { type AppBindings, withActorIdentity } from "../http/context.js";
import { createScopedDeploymentObservation } from "./scoped-service.js";

export function createDeploymentsHttp() {
  const app = new Hono<AppBindings>();
  app.get("/:projectId/production", async (c) => {
    const parsed = InspectProductionInputSchema.safeParse({
      project_id: c.req.param("projectId"),
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    const result = await withActorIdentity(c, (actor) =>
      createScopedDeploymentObservation(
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
      createScopedDeploymentObservation(createDatabaseScope(c.env)).history(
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
      createScopedDeploymentObservation(createDatabaseScope(c.env)).inspect(
        actor,
        parsed.data.project_id,
        parsed.data.deployment_id,
      ),
    );
    return c.json(result);
  });
  return app;
}
