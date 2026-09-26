// @ts-check

const COMMON_GITHUB = {
  githubOrganization: "vibeeasy",
  githubStarterTemplate: "vibeeasy/starter",
  githubAppId: "5010312",
  githubInstallationId: "163234228",
};

const COMMON_INFRA = {
  cloudflareAccountId: "62d47eb3ba7509bb22cb21b0fc26685f",
  neonRegionId: "aws-us-east-1",
};

const DEVELOPMENT_CLOUDFLARE_ACCOUNT_ID =
  "672764fb301314616907f08c99358164";

/** @type {Record<import("./environments.d.ts").EnvironmentName, import("./environments.d.ts").EnvironmentConfig>} */
export const ENVIRONMENTS = {
  local: {
    environment: "local",
    authUrl: "http://localhost:8788",
    platformUrl: "http://localhost:8787",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    sandboxHostname: "sandbox.vibeeasy.dev",
    sandboxSleepAfter: "2m",
    ...COMMON_GITHUB,
    ...COMMON_INFRA,
    appsDomain: "apps.localhost",
    destructiveTestsAllowed: true,
  },
  development: {
    environment: "development",
    authUrl: "https://auth-dev.vibeeasy.workers.dev",
    platformUrl: "https://api-dev.vibeeasy.workers.dev",
    authServiceName: "auth-dev",
    platformServiceName: "api-dev",
    sandboxHostname: "sandbox-dev.vibeeasy.workers.dev",
    sandboxSleepAfter: "2m",
    ...COMMON_GITHUB,
    ...COMMON_INFRA,
    cloudflareAccountId: DEVELOPMENT_CLOUDFLARE_ACCOUNT_ID,
    appsDomain: "apps.vibeeasy.dev",
    destructiveTestsAllowed: true,
  },
  production: {
    environment: "production",
    authUrl: "https://auth.vibeeasy.com",
    platformUrl: "https://api.vibeeasy.com",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    sandboxHostname: "sandbox.vibeeasy.com",
    sandboxSleepAfter: "2m",
    ...COMMON_GITHUB,
    ...COMMON_INFRA,
    appsDomain: "apps.vibeeasy.com",
    destructiveTestsAllowed: false,
  },
  test: {
    environment: "test",
    authUrl: "https://auth-dev.vibeeasy.workers.dev",
    platformUrl: "https://api-dev.vibeeasy.workers.dev",
    authServiceName: "auth-dev",
    platformServiceName: "api-dev",
    sandboxHostname: "sandbox-dev.vibeeasy.workers.dev",
    sandboxSleepAfter: "2m",
    ...COMMON_GITHUB,
    ...COMMON_INFRA,
    cloudflareAccountId: DEVELOPMENT_CLOUDFLARE_ACCOUNT_ID,
    appsDomain: "apps.vibeeasy.dev",
    destructiveTestsAllowed: true,
  },
};

/**
 * @param {string} name
 * @returns {import("./environments.d.ts").EnvironmentConfig}
 */
export function getEnvironmentConfig(name) {
  const raw = name?.trim().toLowerCase() || "development";
  const normalized =
    raw === "preview"
      ? "test"
      : raw === "dev"
        ? "development"
        : /** @type {import("./environments.d.ts").EnvironmentName} */ (raw);
  const config = ENVIRONMENTS[normalized];
  if (!config) {
    const valid = Object.keys(ENVIRONMENTS).join(", ");
    throw new Error(`Unknown environment "${name}". Expected one of: ${valid}`);
  }
  return config;
}

/**
 * @param {import("./environments.d.ts").EnvironmentConfig} config
 * @returns {import("./environments.d.ts").DerivedEnvironmentCoordinates}
 */
export function getDerivedCoordinates(config) {
  return {
    mcpResourceUrl: new URL("/mcp", config.platformUrl).toString(),
    authIssuerUrl: new URL("/api/auth", config.authUrl).toString(),
    authJwksUrl: new URL("/api/auth/jwks", config.authUrl).toString(),
  };
}
