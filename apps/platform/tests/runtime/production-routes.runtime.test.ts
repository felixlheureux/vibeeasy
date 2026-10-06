import { env } from "cloudflare:workers";
import {
  newId,
  type ProductionRoute,
  productionCandidateScriptName,
  productionRouteBody,
  productionRouteKey,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { KVProductionRoutes } from "../../src/deployments/kv-routes.js";

it("real KV binding stores canonical routes and validates exact successor generations", async () => {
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
  const routes = new KVProductionRoutes(env.PRODUCTION_ROUTES),
    signal = new AbortController().signal;
  const key = productionRouteKey(project);
  try {
    expect(await routes.inspect(project, signal)).toBeNull();
    await routes.replace(a, signal);
    const first = await routes.inspect(project, signal);
    expect(first?.route).toEqual(a);
    expect(await env.PRODUCTION_ROUTES.get(key)).toBe(productionRouteBody(a));
    await routes.replace(b, signal);
    expect((await routes.inspect(project, signal))?.route).toEqual(b);
    await env.PRODUCTION_ROUTES.put(
      key,
      JSON.stringify({ ...b, project: newId("project") }),
    );
    await expect(routes.inspect(project, signal)).rejects.toThrow();
  } finally {
    await env.PRODUCTION_ROUTES.delete(key);
  }
});
