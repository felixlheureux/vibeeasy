import { describe, expect, it } from "vitest";
import {
  assertDashboardDevelopmentSelection,
  dashboardDevelopmentProfile,
} from "../src/dashboard-development.ts";

describe("dashboard development targets", () => {
  it("keeps local and cloud sessions on separate loopback hosts", () => {
    expect(dashboardDevelopmentProfile("local")).toMatchObject({
      dashboardUrl: "http://127.0.0.1:5173",
      platformUrl: "http://localhost:8787",
      platformServiceName: "vibeeasy-platform",
      remote: false,
    });
    expect(dashboardDevelopmentProfile("cloud")).toMatchObject({
      dashboardUrl: "http://localhost:5173",
      platformUrl: "https://api-dev.vibeeasy.dev",
      platformServiceName: "api-dev",
      remote: true,
    });
  });

  it("rejects implicit, inherited and unauthorized targets", () => {
    expect(() => assertDashboardDevelopmentSelection(undefined, {})).toThrow();
    expect(() =>
      assertDashboardDevelopmentSelection("production", {}),
    ).toThrow();
    expect(() =>
      assertDashboardDevelopmentSelection("local", {
        CLOUDFLARE_API_TOKEN: "inherited",
      }),
    ).toThrow();
    expect(() => assertDashboardDevelopmentSelection("cloud", {})).toThrow();
    expect(() =>
      assertDashboardDevelopmentSelection("cloud", {
        VIBEEASY_ENVIRONMENT: "production",
        CLOUDFLARE_API_TOKEN: "token",
        CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
      }),
    ).toThrow();
    expect(
      assertDashboardDevelopmentSelection("cloud", {
        CLOUDFLARE_API_TOKEN: "token",
        CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
      }),
    ).toBe("cloud");
  });
});
