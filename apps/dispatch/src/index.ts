import { PRODUCTION_ROUTE_CACHE_TTL_SECONDS } from "@vibeeasy/config";
import {
  parseProductionRoute,
  productionRouteKey,
  projectIdFromProductionHost,
} from "@vibeeasy/contracts";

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
    const projectId = projectIdFromProductionHost(
      new URL(request.url).hostname,
      env.APPS_DOMAIN,
    );
    if (!projectId) return new Response("Not Found", { status: 404 });
    try {
      const object = await env.PRODUCTION_ROUTES.get(
        productionRouteKey(projectId),
        { type: "text", cacheTtl: PRODUCTION_ROUTE_CACHE_TTL_SECONDS },
      );
      if (object === null)
        return new Response("Not Found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      const route = parseProductionRoute(object, projectId);
      return await env.DISPATCHER.get(route.script).fetch(request);
    } catch {
      // Customer code/provider exceptions may contain source, credentials or response data.
      console.error("production_route_unavailable");
      return new Response("Application unavailable", {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      });
    }
  },
};
