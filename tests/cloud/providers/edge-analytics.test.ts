import { expect, it } from "vitest";
import { isEdgeAnalyticsScript } from "./edge-analytics.js";

const beacon = {
  src: `https://static.cloudflareinsights.com/beacon.min.js/v${"a".repeat(32)}`,
  inline: false,
  beacon: true,
  type: "module",
  integrity: `sha512-${"a".repeat(86)}==`,
  crossOrigin: "anonymous",
};

it("identifies only the documented external edge analytics beacon", () => {
  expect(isEdgeAnalyticsScript(beacon)).toBe(true);
  for (const patch of [
    { src: "/_astro/client.js" },
    { src: "https://static.cloudflareinsights.com.evil.test/beacon.min.js" },
    { src: "https://static.cloudflareinsights.com/client.js" },
    { src: `${beacon.src}?code=application` },
    { src: "https://user@static.cloudflareinsights.com/beacon.min.js" },
    { inline: true },
    { beacon: false },
    { type: "text/javascript" },
    { integrity: "" },
    { crossOrigin: "" },
  ])
    expect(isEdgeAnalyticsScript({ ...beacon, ...patch })).toBe(false);
});
