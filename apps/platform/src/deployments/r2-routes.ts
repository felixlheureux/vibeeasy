import {
  type ProductionRoute,
  parseProductionRoute,
  productionRouteBody,
  productionRouteKey,
} from "@vibeeasy/contracts";
import type { ProductionRoutes, RouteObservation } from "./activation.js";
import { publicationFailure } from "./publication.js";

type RouteObject = {
  etag: string;
  size: number;
  customMetadata?: Record<string, string>;
};
export interface ProductionRouteBucket {
  head(key: string): Promise<RouteObject | null>;
  put(
    key: string,
    body: string,
    options: {
      onlyIf: { etagMatches: string } | { etagDoesNotMatch: string };
      customMetadata: Record<string, string>;
      httpMetadata: { contentType: string; cacheControl: string };
    },
  ): Promise<RouteObject | null>;
}

/** A timed-out binding PUT may still complete. The durable intent retains its CAS fence. */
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

export class R2ProductionRoutes implements ProductionRoutes {
  constructor(private readonly bucket: ProductionRouteBucket) {
    if (!bucket)
      throw publicationFailure("production_routes_unconfigured", "never");
  }
  async inspect(
    projectId: string,
    signal: AbortSignal,
  ): Promise<RouteObservation | null> {
    signal.throwIfAborted();
    const object = await bounded(
      this.bucket.head(productionRouteKey(projectId)),
      signal,
    );
    if (!object) return null;
    const route = parseProductionRoute(object.customMetadata, projectId);
    if (
      !object.etag ||
      object.etag.length > 128 ||
      object.size !==
        new TextEncoder().encode(productionRouteBody(route)).length
    )
      throw publicationFailure("production_route_integrity");
    return { route, etag: object.etag };
  }
  async replace(
    route: ProductionRoute,
    expectedEtag: string | null,
    signal: AbortSignal,
  ): Promise<void> {
    const body = productionRouteBody(route);
    signal.throwIfAborted();
    const object = await bounded(
      this.bucket.put(productionRouteKey(route.project), body, {
        onlyIf:
          expectedEtag === null
            ? { etagDoesNotMatch: "*" }
            : { etagMatches: expectedEtag },
        customMetadata: { ...route },
        httpMetadata: {
          contentType: "application/json",
          cacheControl: "no-store",
        },
      }),
      signal,
    );
    if (!object) throw publicationFailure("production_route_condition_failed");
    // HEAD inspection, not a PUT receipt alone, proves serving truth to the domain.
  }
}
