import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  parseProductionRoute,
  productionApplicationUrl,
  productionRouteKey,
} from "@vibeeasy/contracts";
import dispatch from "../../../apps/dispatch/src/index.js";
import {
  type CandidateDispatcher,
  CloudflareCandidateHealth,
} from "../../../apps/platform/src/deployments/cloudflare-health.js";
import {
  KVProductionRoutes,
  type ProductionRouteKV,
} from "../../../apps/platform/src/deployments/kv-routes.js";
import { publicationBytes } from "../../../apps/platform/src/deployments/publication.js";

interface Env {
  ACCESS: string;
  FIXTURE_PROJECT: string;
  FIXTURE_CANDIDATES: string;
  PRODUCTION_ROUTES: ProductionRouteKV & {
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
    const routes = new KVProductionRoutes(env.PRODUCTION_ROUTES);
    try {
      if (path === "/ready") return new Response(env.ACCESS);
      if (path === "/clear" && request.method === "POST") {
        await env.PRODUCTION_ROUTES.delete(
          productionRouteKey(env.FIXTURE_PROJECT),
        );
        return new Response(null, { status: 204 });
      }
      if (path === "/head")
        return Response.json(await routes.inspect(env.FIXTURE_PROJECT, signal));
      if (path.startsWith("/auth/")) {
        const candidate = path.slice("/auth/".length);
        if (!env.FIXTURE_CANDIDATES.split(",").includes(candidate))
          return new Response(null, { status: 400 });
        return env.DISPATCHER.get(candidate).fetch(
          new Request("https://candidate.fixture.test/auth"),
        );
      }
      if (path.startsWith("/candidate/")) {
        const candidate = path.slice("/candidate/".length);
        if (!env.FIXTURE_CANDIDATES.split(",").includes(candidate))
          return new Response(null, { status: 400 });
        return env.DISPATCHER.get(candidate).fetch(
          new Request("https://candidate.fixture.test/api/marker"),
        );
      }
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
        ) as { route: Record<string, string> };
        const route = parseProductionRoute(
          JSON.stringify(input.route),
          env.FIXTURE_PROJECT,
        );
        if (!env.FIXTURE_CANDIDATES.split(",").includes(route.script))
          return new Response(null, { status: 400 });
        await routes.replace(route, signal);
        return new Response(null, { status: 204 });
      }
      if (path === "/serve") {
        return dispatch.fetch(
          new Request(
            `${productionApplicationUrl(env.FIXTURE_PROJECT, "apps.fixture.test")}/api/marker`,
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
