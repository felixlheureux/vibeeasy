import { CONFIG_BY_KEY, CONFIG_CONTRACT } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";

describe("configuration contract", () => {
  it("registers all expected keys with explicit metadata", () => {
    expect(CONFIG_CONTRACT.length).toBeGreaterThan(15);

    for (const item of CONFIG_CONTRACT) {
      expect(item.key).toMatch(/^[A-Z0-9_]+$/);
      expect([
        "secret",
        "public_config",
        "operator_credential",
        "local_credential",
        "test_credential",
        "derived",
      ]).toContain(item.kind);
      expect([
        "doppler",
        "git",
        "ci_bootstrap",
        "opentofu",
        "git_sha",
        "provider",
      ]).toContain(item.source);
      expect([
        "auth",
        "platform",
        "dashboard",
        "local_db",
        "infra",
        "deploy",
        "cloud_test",
        "ci_bootstrap",
      ]).toContain(item.owner);
      expect(item.destinations.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(5);
    }
  });

  it("projects the Live namespace only to Platform, Dispatch and infrastructure", () => {
    expect(CONFIG_BY_KEY.get("VIBEEASY_APPS_DOMAIN")?.destinations).toEqual([
      "dispatch_var",
      "platform_var",
      "tofu_env",
    ]);
  });

  it("enforces strict destination isolation for sensitive secrets", () => {
    const authSecret = CONFIG_BY_KEY.get("BETTER_AUTH_SECRET");
    expect(authSecret).toBeDefined();
    expect(authSecret?.kind).toBe("secret");
    expect(authSecret?.destinations).toEqual(["auth_secret"]);
    expect(authSecret?.forbiddenDestinations).toContain("platform");
    expect(authSecret?.forbiddenDestinations).toContain("infra");

    expect(CONFIG_CONTRACT.some((item) => item.key.includes("GITHUB"))).toBe(
      false,
    );

    const sandboxSecret = CONFIG_BY_KEY.get("SANDBOX_ACCESS_SECRET");
    expect(sandboxSecret).toBeDefined();
    expect(sandboxSecret?.destinations).toEqual(["platform_secret"]);
    expect(sandboxSecret?.forbiddenDestinations).toContain("auth");

    const cfToken = CONFIG_BY_KEY.get("CLOUDFLARE_API_TOKEN");
    const d1Token = CONFIG_BY_KEY.get("PRODUCTION_D1_API_TOKEN");
    expect(d1Token?.optional).toBe(true);
    expect(d1Token?.destinations).toEqual(["platform_secret"]);
    expect(d1Token?.forbiddenDestinations).toContain("auth");
    expect(cfToken?.destinations).not.toContain("auth_secret");
    expect(cfToken?.destinations).not.toContain("platform_secret");
    expect(cfToken?.forbiddenDestinations).toContain("auth");
    expect(cfToken?.forbiddenDestinations).toContain("platform");

    const neonKey = CONFIG_BY_KEY.get("NEON_API_KEY");
    expect(neonKey?.destinations).not.toContain("auth_secret");
    expect(neonKey?.destinations).not.toContain("platform_secret");
    expect(neonKey?.forbiddenDestinations).toContain("auth");
    expect(neonKey?.forbiddenDestinations).toContain("platform");
  });
});
