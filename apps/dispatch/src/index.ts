import { PRODUCTION_ROUTE_CACHE_TTL_SECONDS } from "@vibeeasy/config";
import {
  newId,
  parseProductionRoute,
  productionRouteKey,
  projectIdFromProductionHost,
} from "@vibeeasy/contracts";
import { type DispatchPhase, dispatchFailure } from "./failure.js";

interface DispatchEnv {
  APPS_DOMAIN: string;
  PRODUCTION_ROUTES: {
    get(
      key: string,
      options: { type: "text"; cacheTtl: number },
    ): Promise<string | null>;
  };
  DISPATCHER: {
    get(scriptName: string): { fetch(request: Request): Promise<Response> };
  };
}

export default {
  async fetch(request: Request, env: DispatchEnv): Promise<Response> {
    const requestId = newId("request");
    let phase: DispatchPhase = "hostname";
    let projectId: string | null = null;
    let deploymentId: string | undefined;
    try {
      projectId = projectIdFromProductionHost(
        new URL(request.url).hostname,
        env.APPS_DOMAIN,
      );
      if (!projectId) return new Response("Not Found", { status: 404 });
      phase = "route.read";
      const object = await env.PRODUCTION_ROUTES.get(
        productionRouteKey(projectId),
        { type: "text", cacheTtl: PRODUCTION_ROUTE_CACHE_TTL_SECONDS },
      );
      if (object === null)
        return new Response("Not Found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      phase = "route.validate";
      const route = parseProductionRoute(object, projectId);
      deploymentId = route.deployment;
      phase = "candidate.lookup";
      const candidate = env.DISPATCHER.get(route.script);
      phase = "candidate.fetch";
      return await candidate.fetch(request);
    } catch (error) {
      const headers = new Headers({
        "Cache-Control": "no-store",
        "Request-Id": requestId,
      });
      try {
        const errorId = crypto.randomUUID();
        console.error({
          event: "production_route_unavailable",
          service: "dispatch",
          phase,
          request_id: requestId,
          error_id: errorId,
          ...(projectId ? { project_id: projectId } : {}),
          ...(deploymentId ? { deployment_id: deploymentId } : {}),
          exception: dispatchFailure(error, phase),
        });
        headers.set("Error-Id", errorId);
      } catch {
        /* A failed custom log sink cannot change serving behavior. */
      }
      return new Response("Application unavailable", {
        status: 502,
        headers,
      });
    }
  },
};
