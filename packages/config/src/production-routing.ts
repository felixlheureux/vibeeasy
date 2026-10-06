/** Code-owned serving policy; KV caches both positive and negative reads. */
export const PRODUCTION_ROUTE_CACHE_TTL_SECONDS = 30;

/** Deployment coordinate supplied by the OpenTofu output to both serving Workers. */
export function productionRouteKvId(
  env: Record<string, string | undefined>,
  deploy: boolean,
): string {
  const placeholder = "00000000000000000000000000000000";
  const id = deploy ? (env.VIBEEASY_PRODUCTION_ROUTE_KV_ID ?? "") : placeholder;
  if (!/^[0-9a-f]{32}$/i.test(id) || (deploy && id === placeholder))
    throw new Error(
      "VIBEEASY_PRODUCTION_ROUTE_KV_ID must be a real 32-hex OpenTofu namespace ID",
    );
  return id;
}
