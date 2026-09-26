import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";

describe("committed environments configuration", () => {
  it("provides valid configurations for local, development, production, and test", () => {
    const envs = ["local", "development", "production", "test"] as const;

    for (const env of envs) {
      const config = getEnvironmentConfig(env);
      expect(config.environment).toBe(env);

      // Check URL validity
      const authUrl = new URL(config.authUrl);
      const platformUrl = new URL(config.platformUrl);
      expect(["http:", "https:"]).toContain(authUrl.protocol);
      expect(["http:", "https:"]).toContain(platformUrl.protocol);

      // Derived URLs
      const derived = getDerivedCoordinates(config);
      expect(derived.mcpResourceUrl).toBe(`${config.platformUrl}/mcp`);
      expect(derived.authIssuerUrl).toBe(`${config.authUrl}/api/auth`);
      expect(derived.authJwksUrl).toBe(`${config.authUrl}/api/auth/jwks`);

      // Coordinates
      expect(config.githubAppId).toMatch(/^\d+$/);
      expect(config.githubInstallationId).toMatch(/^\d+$/);
      expect(config.cloudflareAccountId).toMatch(/^[0-9a-f]{32}$/i);
      expect(config.neonRegionId).toBeTruthy();
    }
  });

  it("preserves supported environment aliases", () => {
    expect(getEnvironmentConfig("dev")).toBe(
      getEnvironmentConfig("development"),
    );
    expect(getEnvironmentConfig("preview")).toBe(getEnvironmentConfig("test"));
  });

  it("throws for unknown environment names", () => {
    expect(() => getEnvironmentConfig("staging_invalid")).toThrow(
      /Unknown environment/,
    );
  });
});
