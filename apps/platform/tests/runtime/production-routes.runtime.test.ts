import { env } from "cloudflare:workers";
import {
  newId,
  type ProductionRoute,
  productionCandidateScriptName,
  productionRouteBody,
  productionRouteKey,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { R2ProductionRoutes } from "../../src/deployments/r2-routes.js";

it("real R2 binding fences initial creation, exact metadata replacement and delayed old writes with distinct ETags", async () => {
  const project = newId("project"),
    deployment = newId("deployment");
  const a: ProductionRoute = {
    version: "1",
    project,
    deployment,
    script: productionCandidateScriptName(project, deployment),
    fingerprint: "a".repeat(64),
    generation: "1",
  };
  const next = newId("deployment");
  const b: ProductionRoute = {
    ...a,
    deployment: next,
    script: productionCandidateScriptName(project, next),
    generation: "2",
  };
  const routes = new R2ProductionRoutes(env.PRODUCTION_ROUTES),
    signal = new AbortController().signal;
  const key = productionRouteKey(project);
  try {
    expect(await routes.inspect(project, signal)).toBeNull();
    await routes.replace(a, null, signal);
    const first = await routes.inspect(project, signal);
    expect(first?.route).toEqual(a);
    expect(await (await env.PRODUCTION_ROUTES.get(key))?.text()).toBe(
      productionRouteBody(a),
    );
    await expect(routes.replace(b, null, signal)).rejects.toThrow();
    if (!first) throw new Error("Missing initial route");
    await routes.replace(b, first.etag, signal);
    const second = await routes.inspect(project, signal);
    expect(second?.route).toEqual(b);
    expect(second?.etag).not.toBe(first.etag);
    await expect(routes.replace(a, first.etag, signal)).rejects.toThrow();
    expect((await routes.inspect(project, signal))?.route).toEqual(b);
  } finally {
    await env.PRODUCTION_ROUTES.delete(key);
  }
});
