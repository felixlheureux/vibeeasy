import { expect, it } from "vitest";
import {
  PRODUCTION_ROUTE_CACHE_TTL_SECONDS,
  productionRouteKvId,
} from "../src/production-routing.js";

it("owns the KV cache policy and rejects missing/placeholder/invalid deployed coordinates", () => {
  expect(PRODUCTION_ROUTE_CACHE_TTL_SECONDS).toBe(30);
  expect(
    productionRouteKvId(
      { VIBEEASY_PRODUCTION_ROUTE_KV_ID: "a".repeat(32) },
      true,
    ),
  ).toBe("a".repeat(32));
  for (const id of [undefined, "", "0".repeat(32), "invalid", "a".repeat(31)])
    expect(() =>
      productionRouteKvId({ VIBEEASY_PRODUCTION_ROUTE_KV_ID: id }, true),
    ).toThrow();
  expect(
    productionRouteKvId(
      { VIBEEASY_PRODUCTION_ROUTE_KV_ID: "a".repeat(32) },
      false,
    ),
  ).toBe("0".repeat(32));
});
