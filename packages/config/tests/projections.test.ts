import {
  buildAuthSecretProjection,
  buildPlatformSecretProjection,
  buildSentryUploadEnv,
  buildSentryVerificationEnv,
  buildTofuChildEnv,
  buildWranglerDeployEnv,
  CONFIG_BY_KEY,
  getEnvironmentConfig,
  resolveDopplerConfig,
  validateAppAuthRootSecret,
} from "@vibeeasy/config";
import { describe, expect, it } from "vitest";

describe("configuration projections and allowlisting", () => {
  const dummySecrets = {
    BETTER_AUTH_SECRET: "test-auth-secret-12345678901234567890",
    GITHUB_APP_PRIVATE_KEY_PKCS8:
      "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----",
    SANDBOX_ACCESS_SECRET: "test-sandbox-access-secret-12345",
    CLOUDFLARE_API_TOKEN: "test-cf-token-12345",
    NEON_API_KEY: "test-neon-key-12345",
    CLOUDFLARE_ACCOUNT_ID: "11111111111111111111111111111111",
    CLOUDFLARE_ZONE_ID: "22222222222222222222222222222222",
    NEON_REGION_ID: "aws-us-east-1",
    DATABASE_URL: "postgres://user:pass@localhost:5432/test",
    PATH: "/bin:/usr/bin",
    HOME: "/home/test",
    SECRET_ACCIDENTAL_LEAK: "do-not-forward-me",
    TF_VAR_cloudflare_account_id: "ffffffffffffffffffffffffffffffff",
  };

  it("isolates runtime DSNs from tooling credentials and sibling Workers", () => {
    const source = {
      ...dummySecrets,
      SENTRY_AUTH_DSN: "https://auth@o1.ingest.sentry.io/1",
      SENTRY_PLATFORM_DSN: "https://platform@o1.ingest.sentry.io/2",
      SENTRY_CONTROL_PANEL_DSN: "dashboard-only",
      SENTRY_AUTH_TOKEN: "upload-only",
      SENTRY_VERIFICATION_TOKEN: "read-only",
      SENTRY_ORG: "org",
      SENTRY_AUTH_PROJECT: "auth",
      SENTRY_PLATFORM_PROJECT: "platform",
    };
    expect(buildAuthSecretProjection(source)).toHaveProperty(
      "SENTRY_AUTH_DSN",
      source.SENTRY_AUTH_DSN,
    );
    expect(buildPlatformSecretProjection(source)).toHaveProperty(
      "SENTRY_PLATFORM_DSN",
      source.SENTRY_PLATFORM_DSN,
    );
    for (const projection of [
      buildAuthSecretProjection(source),
      buildPlatformSecretProjection(source),
      buildWranglerDeployEnv(source),
      buildTofuChildEnv(source),
    ]) {
      expect(projection).not.toHaveProperty("SENTRY_AUTH_TOKEN");
      expect(projection).not.toHaveProperty("SENTRY_VERIFICATION_TOKEN");
      expect(projection).not.toHaveProperty("SENTRY_CONTROL_PANEL_DSN");
    }
    expect(buildAuthSecretProjection(source)).not.toHaveProperty(
      "SENTRY_PLATFORM_DSN",
    );
    expect(buildPlatformSecretProjection(source)).not.toHaveProperty(
      "SENTRY_AUTH_DSN",
    );
    expect(buildSentryUploadEnv("auth", source)).toEqual({
      PATH: source.PATH,
      HOME: source.HOME,
      SENTRY_AUTH_TOKEN: "upload-only",
      SENTRY_ORG: "org",
      SENTRY_PROJECT: "auth",
    });
    expect(buildSentryVerificationEnv(source)).toEqual({
      PATH: source.PATH,
      HOME: source.HOME,
      SENTRY_VERIFICATION_TOKEN: "read-only",
      SENTRY_ORG: "org",
      SENTRY_AUTH_PROJECT: "auth",
      SENTRY_PLATFORM_PROJECT: "platform",
    });
    expect(() =>
      buildSentryVerificationEnv({ ...source, SENTRY_VERIFICATION_TOKEN: "" }),
    ).toThrow("CONFIGURATION:");
    for (const key of [
      "SENTRY_AUTH_DSN",
      "SENTRY_AUTH_TOKEN",
      "SENTRY_ORG",
      "SENTRY_AUTH_PROJECT",
    ] as const) {
      expect(() =>
        buildSentryUploadEnv("auth", { ...source, [key]: "" }),
      ).toThrow("CONFIGURATION:");
    }
  });

  it("builds auth secret projection with only auth-owned secrets", () => {
    const projected = buildAuthSecretProjection(dummySecrets);
    expect(projected).toEqual({
      BETTER_AUTH_SECRET: "test-auth-secret-12345678901234567890",
    });
    expect(
      (projected as Record<string, string>).GITHUB_APP_PRIVATE_KEY_PKCS8,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).SANDBOX_ACCESS_SECRET,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).CLOUDFLARE_API_TOKEN,
    ).toBeUndefined();
  });

  it("throws when auth secret is missing", () => {
    expect(() => buildAuthSecretProjection({})).toThrow(
      /Missing required auth secret/,
    );
  });

  it("builds platform secret projection with only canonical platform-owned secrets", () => {
    const projected = buildPlatformSecretProjection(dummySecrets);
    expect(projected).toEqual({
      SANDBOX_ACCESS_SECRET: "test-sandbox-access-secret-12345",
    });
    expect(
      (projected as Record<string, string>).BETTER_AUTH_SECRET,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).CLOUDFLARE_API_TOKEN,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).R2_ACCESS_KEY_ID,
    ).toBeUndefined();
  });

  it("boots with only the Sandbox preview signing secret", () => {
    expect(
      buildPlatformSecretProjection({
        SANDBOX_ACCESS_SECRET: "preview-signing",
      }),
    ).toEqual({ SANDBOX_ACCESS_SECRET: "preview-signing" });
  });

  it("projects an optional dedicated production D1 credential only to Platform", () => {
    const input = { ...dummySecrets, PRODUCTION_D1_API_TOKEN: "d1-only-token" };
    expect(buildPlatformSecretProjection(input)).toEqual({
      SANDBOX_ACCESS_SECRET: dummySecrets.SANDBOX_ACCESS_SECRET,
      PRODUCTION_D1_API_TOKEN: "d1-only-token",
    });
    expect(buildAuthSecretProjection(input)).not.toHaveProperty(
      "PRODUCTION_D1_API_TOKEN",
    );
    expect(buildWranglerDeployEnv(input)).not.toHaveProperty(
      "PRODUCTION_D1_API_TOKEN",
    );
    expect(buildTofuChildEnv(input)).not.toHaveProperty(
      "PRODUCTION_D1_API_TOKEN",
    );
  });

  it("projects the candidate publication credential only to Platform", () => {
    const input = {
      ...dummySecrets,
      PRODUCTION_WFP_API_TOKEN: "wfp-only-token",
    };
    expect(buildPlatformSecretProjection(input)).toHaveProperty(
      "PRODUCTION_WFP_API_TOKEN",
      "wfp-only-token",
    );
    for (const projection of [
      buildAuthSecretProjection(input),
      buildWranglerDeployEnv(input),
      buildTofuChildEnv(input),
    ])
      expect(projection).not.toHaveProperty("PRODUCTION_WFP_API_TOKEN");
  });

  it("projects App auth root only to Platform and preserves exact UTF-8 IKM", () => {
    const root = " 0123456789abcdef0123456789abcdef ";
    const input = { ...dummySecrets, VIBEEASY_APP_AUTH_ROOT_SECRET: root };
    expect(
      buildPlatformSecretProjection(input).VIBEEASY_APP_AUTH_ROOT_SECRET,
    ).toBe(root);
    for (const projection of [
      buildAuthSecretProjection(input),
      buildWranglerDeployEnv(input),
      buildTofuChildEnv(input),
    ]) {
      expect(projection).not.toHaveProperty("VIBEEASY_APP_AUTH_ROOT_SECRET");
      expect(JSON.stringify(projection)).not.toContain(root);
    }
    const contract = CONFIG_BY_KEY.get("VIBEEASY_APP_AUTH_ROOT_SECRET");
    expect(contract).toMatchObject({
      owner: "platform",
      kind: "secret",
      optional: true,
      destinations: ["platform_secret"],
    });
    expect(contract?.forbiddenDestinations).toEqual(
      expect.arrayContaining([
        "auth",
        "dashboard",
        "browser",
        "mcp",
        "dispatch",
        "infra",
        "cloud_test",
      ]),
    );
    expect(validateAppAuthRootSecret("é".repeat(16))).toBe("é".repeat(16));
    for (const invalid of [undefined, "", " ".repeat(32), "x".repeat(31)]) {
      expect(() => validateAppAuthRootSecret(invalid)).toThrow(
        "CONFIGURATION:",
      );
    }
    for (const invalid of ["", "x".repeat(31)]) {
      expect(() =>
        buildPlatformSecretProjection({
          ...dummySecrets,
          VIBEEASY_APP_AUTH_ROOT_SECRET: invalid,
        }),
      ).toThrow("CONFIGURATION:");
    }
  });

  it("throws when platform secrets are missing", () => {
    expect(() => buildPlatformSecretProjection({})).toThrow(
      /Missing required platform secrets/,
    );
  });

  it("builds sanitized OpenTofu environment containing only essentials and tofu vars", () => {
    const envConfig = getEnvironmentConfig("development");
    const tofuEnv = buildTofuChildEnv(dummySecrets, envConfig);

    expect(tofuEnv.PATH).toBe("/bin:/usr/bin");
    expect(tofuEnv.HOME).toBe("/home/test");
    expect(tofuEnv.CLOUDFLARE_API_TOKEN).toBe("test-cf-token-12345");
    expect(tofuEnv.NEON_API_KEY).toBe("test-neon-key-12345");
    expect(tofuEnv.TF_VAR_cloudflare_account_id).toBe(
      dummySecrets.CLOUDFLARE_ACCOUNT_ID,
    );
    expect(tofuEnv.TF_VAR_neon_region_id).toBe(dummySecrets.NEON_REGION_ID);
    expect(tofuEnv.TF_VAR_cloudflare_zone_id).toBe(
      dummySecrets.CLOUDFLARE_ZONE_ID,
    );
    expect(tofuEnv.TF_VAR_auth_hostname).toBe("auth-dev.vibeeasy.dev");
    expect(tofuEnv.TF_VAR_platform_hostname).toBe("api-dev.vibeeasy.dev");
    expect(tofuEnv.TF_VAR_preview_base_hostname).toBe("preview.vibeeasy.dev");
    expect(tofuEnv.TF_VAR_enable_preview_routing).toBe("true");
    expect(tofuEnv.TF_VAR_apps_domain).toBe("apps.vibeeasy.dev");
    expect(tofuEnv.TF_VAR_enable_apps_routing).toBe("true");
    expect(tofuEnv.TF_VAR_backup_bucket_name).toBeUndefined();

    // Verify secrets are NOT leaked to OpenTofu
    expect(tofuEnv.BETTER_AUTH_SECRET).toBeUndefined();
    expect(tofuEnv.GITHUB_APP_PRIVATE_KEY_PKCS8).toBeUndefined();
    expect(tofuEnv.SANDBOX_ACCESS_SECRET).toBeUndefined();
    expect(tofuEnv.SECRET_ACCIDENTAL_LEAK).toBeUndefined();
  });

  it("builds Wrangler deploy environment without leaking sibling secrets", () => {
    const wranglerEnv = buildWranglerDeployEnv(dummySecrets);
    expect(wranglerEnv.PATH).toBe("/bin:/usr/bin");
    expect(wranglerEnv.CLOUDFLARE_API_TOKEN).toBe("test-cf-token-12345");
    expect(wranglerEnv.BETTER_AUTH_SECRET).toBeUndefined();
    expect(wranglerEnv.GITHUB_APP_PRIVATE_KEY_PKCS8).toBeUndefined();
    expect(wranglerEnv.SANDBOX_ACCESS_SECRET).toBeUndefined();
  });

  it("resolves Doppler configuration correctly", () => {
    expect(resolveDopplerConfig("development")).toBe("dev");
    expect(resolveDopplerConfig("production")).toBe("prd");
    expect(resolveDopplerConfig("test")).toBe("test");
    expect(resolveDopplerConfig("local")).toBe("dev_personal");
    // Respects dev_ops alias if provided
    expect(resolveDopplerConfig("development", "dev_ops")).toBe("dev_ops");
    // Respects preferOps flag
    expect(resolveDopplerConfig("development", undefined, true)).toBe(
      "dev_ops",
    );
    expect(resolveDopplerConfig("development", "dev", true)).toBe("dev_ops");
    expect(resolveDopplerConfig("production", undefined, true)).toBe("prd_ops");
  });
});
