import { afterEach, describe, expect, it, vi } from "vitest";
import { cloudTestConfig, d1ProviderTestConfig } from "./config.js";

afterEach(() => vi.unstubAllEnvs());
function configure(id: string) {
  vi.stubEnv("VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID", id);
  vi.stubEnv(
    "VIBEEASY_CLOUD_TEST_DATABASE_URL",
    "postgresql://localhost/unused",
  );
  vi.stubEnv("VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN", "fixture-token");
}

describe("cloud application identity configuration", () => {
  it("fails D1 preflight without credentials or for a production/local environment", () => {
    const config = {
      VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
      VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN: "fixture-token",
    };
    expect(d1ProviderTestConfig(config).accountId).toBe(
      config.VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID,
    );
    expect(() => d1ProviderTestConfig({})).toThrow("PREFLIGHT");
    expect(() =>
      d1ProviderTestConfig({ ...config, VIBEEASY_ENVIRONMENT: "production" }),
    ).toThrow("PREFLIGHT");
    expect(() =>
      d1ProviderTestConfig({ ...config, VIBEEASY_ENVIRONMENT: "local" }),
    ).toThrow("PREFLIGHT");
  });
  it.each([
    "d5bc37ac9c6c4ac8995c36678baabeff",
    "a03acadc-51a0-4d1d-9d4a-0004892bba08",
  ])("accepts provider-observed application identity %s", (id) => {
    configure(id);
    expect(cloudTestConfig("test").cloudflare.containerApplicationId).toBe(id);
  });
  it.each([
    "not-an-id",
    "d5bc37ac9c6c4ac8995c36678baabef",
    "d5bc37ac9c6c4ac8995c36678baabeffx",
  ])("rejects malformed application identity %s", (id) => {
    configure(id);
    expect(() => cloudTestConfig("test")).toThrow("Container application ID");
  });
});
