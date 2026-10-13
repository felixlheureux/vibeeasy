import { expect, it } from "vitest";
import type { CloudAcceptanceWorld } from "./fixtures.js";
import type { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

it.each(["website-template", "game-template"])(
  "retains the %s assertion location without external message or stack content",
  (template) => {
    const error = new Error("secret-token and untrusted response body");
    error.stack = `Error: secret-token\n at tests/cloud/${template}.cloud.test.ts:195:13\n external secret-token`;
    const evidence = failureEvidence(error);
    expect(evidence.location).toBe(`${template}.cloud.test.ts:195:13`);
    expect(JSON.stringify(evidence)).not.toContain("secret-token");
    expect(JSON.stringify(evidence)).not.toContain("untrusted response");
  },
);

it("retains the original cleanup failure and ownership while closing independent clients", async () => {
  const original = new Error("internal Sandbox destroy RPC HTTP 503");
  const closed: string[] = [];
  const world = {
    browser: {
      close: async () => {
        closed.push("browser");
      },
    },
    client: {
      close: async () => {
        closed.push("client");
      },
    },
    cloudflare: {
      cleanup: async () => {
        throw original;
      },
    },
    postgres: {
      cleanup: async () => {
        throw Error("must retain failed Project ownership");
      },
      close: async () => {
        closed.push("postgres");
      },
    },
  } as unknown as CloudAcceptanceWorld;
  const release = {
    inventory: async () => ({ releases: [] }),
    close: async () => {
      closed.push("release");
    },
  } as unknown as ProductionReleaseFixture;
  expect(
    await cleanupAcceptance(
      world,
      release,
      [{ id: "owned-public", internalId: "owned-internal" }],
      false,
    ),
  ).toEqual([original]);
  expect(closed).toEqual(["browser", "client", "postgres", "release"]);
});
