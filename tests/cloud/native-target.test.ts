import { describe, expect, it, vi } from "vitest";
import { CloudflareFixture } from "./providers/cloudflare.js";

const config = {
  accountId: "account",
  apiToken: "secret",
  containerApplicationId: "application",
  platformServiceName: "api-dev",
  destructiveTestsAllowed: true as const,
};

function inventory(
  overrides: Record<string, unknown> = {},
  namespace = "namespace",
) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = String(input);
    return Response.json({
      success: true,
      result: path.includes("containers/applications/")
        ? {
            id: config.containerApplicationId,
            account_id: config.accountId,
            scheduling_policy: "durable_object",
            durable_objects: { namespace_id: "namespace" },
            ...overrides,
          }
        : {
            bindings: [
              {
                type: "durable_object_namespace",
                name: "PROJECT_SANDBOX",
                class_name: "ProjectSandbox",
                namespace_id: namespace,
              },
            ],
          },
    });
  });
}

describe("native cloud acceptance target", () => {
  it("matches actual application ownership and the Worker binding", async () => {
    const fetch = inventory();
    await new CloudflareFixture(config).verifyNativeTarget();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(
      fetch.mock.calls.every(([, init]) => init?.method === undefined),
    ).toBe(true);
  });

  it.each([
    { scheduling_policy: "default" },
    { account_id: "other-account" },
    { id: "other-application" },
    { durable_objects: undefined },
  ])(
    "refuses legacy or mismatched application metadata %j",
    async (overrides) => {
      inventory(overrides);
      await expect(
        new CloudflareFixture(config).verifyNativeTarget(),
      ).rejects.toThrow("PREFLIGHT:");
    },
  );

  it("refuses a Worker bound to a different namespace", async () => {
    inventory({}, "different-namespace");
    await expect(
      new CloudflareFixture(config).verifyNativeTarget(),
    ).rejects.toThrow("PREFLIGHT:");
  });

  it("does not accept failed provider inspection as readiness", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({ success: false }, { status: 403 }),
    );
    await expect(
      new CloudflareFixture(config).verifyNativeTarget(),
    ).rejects.toThrow("HTTP 403");
  });
});
