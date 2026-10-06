import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { parseProductionRoute, productionRouteKey } from "@vibeeasy/contracts";
import dispatch from "../../../apps/dispatch/src/index.js";
import {
  type CandidateDispatcher,
  CloudflareCandidateHealth,
} from "../../../apps/platform/src/deployments/cloudflare-health.js";
import { publicationBytes } from "../../../apps/platform/src/deployments/publication.js";
import {
  type ProductionRouteBucket,
  R2ProductionRoutes,
} from "../../../apps/platform/src/deployments/r2-routes.js";

interface Env {
  ACCESS: string;
  FIXTURE_PROJECT: string;
  FIXTURE_CANDIDATES: string;
  PRODUCTION_ROUTES: ProductionRouteBucket & {
    delete(key: string): Promise<void>;
  };
  DISPATCHER: CandidateDispatcher;
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.headers.get("x-fixture-access") !== env.ACCESS)
      return new Response(null, { status: 404 });
    const path = new URL(request.url).pathname;
    const signal = AbortSignal.timeout(
      DEFAULT_RUNTIME_CONFIG.deployments.healthTimeoutMs,
    );
    const routes = new R2ProductionRoutes(env.PRODUCTION_ROUTES);
    try {
      if (path === "/ready") return new Response(env.ACCESS);
      if (path === "/clear" && request.method === "POST") {
        await env.PRODUCTION_ROUTES.delete(
          productionRouteKey(env.FIXTURE_PROJECT),
        );
        if (await routes.inspect(env.FIXTURE_PROJECT, signal))
          throw new Error("Route cleanup failed");
        return new Response(null, { status: 204 });
      }
      if (path === "/head")
        return Response.json(await routes.inspect(env.FIXTURE_PROJECT, signal));
      if (path.startsWith("/health/")) {
        const candidate = path.slice("/health/".length);
        if (!env.FIXTURE_CANDIDATES.split(",").includes(candidate))
          return new Response(null, { status: 400 });
        await new CloudflareCandidateHealth(
          env.DISPATCHER,
          DEFAULT_RUNTIME_CONFIG.deployments,
        ).verify(candidate, signal);
        return new Response(null, { status: 204 });
      }
      if (path === "/put" && request.method === "POST") {
        const input = JSON.parse(
          new TextDecoder().decode(
            await publicationBytes(request.body, 1024, signal),
          ),
        ) as { route: Record<string, string>; expectedEtag: string | null };
        const route = parseProductionRoute(input.route, env.FIXTURE_PROJECT);
        if (
          !env.FIXTURE_CANDIDATES.split(",").includes(route.script) ||
          (input.expectedEtag !== null &&
            (typeof input.expectedEtag !== "string" ||
              input.expectedEtag.length > 128))
        )
          return new Response(null, { status: 400 });
        await routes.replace(route, input.expectedEtag, signal);
        return new Response(null, { status: 204 });
      }
      if (path === "/serve") {
        return dispatch.fetch(
          new Request(
            `https://${env.FIXTURE_PROJECT}.apps.fixture.test/api/marker`,
          ),
          { ...env, APPS_DOMAIN: "apps.fixture.test" },
        );
      }
      return new Response(null, { status: 404 });
    } catch {
      return new Response("fixture_operation_unavailable", { status: 503 });
    }
  },
};
