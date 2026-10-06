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
      expect(derived.authIssuerUrl).toBe(config.authUrl);
    }
  });

  it("preserves supported environment aliases", () => {
    expect(getEnvironmentConfig("dev")).toBe(
      getEnvironmentConfig("development"),
    );
    expect(getEnvironmentConfig("preview")).toBe(getEnvironmentConfig("test"));
  });

  it("uses owned development and test origins with separate Working and Live namespaces", () => {
    for (const name of ["development", "test"]) {
      const config = getEnvironmentConfig(name);
      expect(config.authUrl).toBe("https://auth-dev.vibeeasy.dev");
      expect(config.platformUrl).toBe("https://api-dev.vibeeasy.dev");
      expect(config.previewDomain).toBe("preview.vibeeasy.dev");
      expect(config.previewHostPrefix).toBe("prj-");
      expect(config.appsDomain).toBe("apps.vibeeasy.dev");
      expect(getDerivedCoordinates(config)).toEqual({
        mcpResourceUrl: "https://api-dev.vibeeasy.dev/mcp",
        authIssuerUrl: "https://auth-dev.vibeeasy.dev",
      });
    }
    expect(getEnvironmentConfig("production").authUrl).toBe(
      "https://auth.vibeeasy.com",
    );
  });

  it("reserves the canonical local and production Live namespaces", () => {
    expect(getEnvironmentConfig("local").appsDomain).toBe("apps.localhost");
    expect(getEnvironmentConfig("production").appsDomain).toBe(
      "apps.vibeeasy.com",
    );
  });

  it("throws for unknown environment names", () => {
    expect(() => getEnvironmentConfig("staging_invalid")).toThrow(
      /Unknown environment/,
    );
  });
});
