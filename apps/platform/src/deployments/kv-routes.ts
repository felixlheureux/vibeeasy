import { PRODUCTION_ROUTE_CACHE_TTL_SECONDS } from "@vibeeasy/config";
import {
  type ProductionRoute,
  parseProductionRoute,
  productionRouteBody,
  productionRouteKey,
} from "@vibeeasy/contracts";
import type { ProductionRoutes, RouteObservation } from "./activation.js";
import { publicationFailure } from "./publication.js";

export interface ProductionRouteKV {
  get(
    key: string,
    options: { type: "text"; cacheTtl: number },
  ): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

/** A timed-out binding PUT may still complete. The durable intent prohibits a second write. */
async function bounded<T>(
  pending: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  let rejectAbort: (reason: Error) => void = () => {};
  const abort = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  const onAbort = () =>
    rejectAbort(publicationFailure("production_route_timeout"));
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    if (signal.aborted) onAbort();
    return await Promise.race([pending, abort]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export class KVProductionRoutes implements ProductionRoutes {
  constructor(private readonly kv: ProductionRouteKV) {
    if (!kv)
      throw publicationFailure("production_routes_unconfigured", "never");
  }
  async inspect(
    projectId: string,
    signal: AbortSignal,
  ): Promise<RouteObservation | null> {
    signal.throwIfAborted();
    const value = await bounded(
      this.kv.get(productionRouteKey(projectId), {
        type: "text",
        cacheTtl: PRODUCTION_ROUTE_CACHE_TTL_SECONDS,
      }),
      signal,
    );
    if (value === null) return null;
    try {
      return { route: parseProductionRoute(value, projectId) };
    } catch {
      throw publicationFailure("production_route_integrity");
    }
  }

  async replace(route: ProductionRoute, signal: AbortSignal): Promise<void> {
    const body = productionRouteBody(route);
    signal.throwIfAborted();
    await bounded(this.kv.put(productionRouteKey(route.project), body), signal);
  }
}
