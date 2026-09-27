export type EnvironmentName = "local" | "development" | "production" | "test";

export interface EnvironmentConfig {
  readonly environment: EnvironmentName;
  readonly authUrl: string;
  readonly platformUrl: string;
  readonly authServiceName: string;
  readonly platformServiceName: string;
  readonly sandboxHostname: string;
  readonly sandboxSleepAfter: string;
  readonly sandboxBackupBucket: string;
  readonly githubOrganization: string;
  readonly githubAppId: string;
  readonly githubInstallationId: string;
  readonly cloudflareAccountId: string;
  readonly neonRegionId: string;
  readonly appsDomain: string;
  readonly destructiveTestsAllowed: boolean;
}

export interface DerivedEnvironmentCoordinates {
  readonly mcpResourceUrl: string;
  readonly authIssuerUrl: string;
  readonly authJwksUrl: string;
}

const COMMON_GITHUB = {
  githubOrganization: "vibeeasy",
  githubAppId: "5010312",
  githubInstallationId: "163234228",
};

const COMMON_INFRA = {
  cloudflareAccountId: "62d47eb3ba7509bb22cb21b0fc26685f",
  neonRegionId: "aws-us-east-1",
};

const DEVELOPMENT_CLOUDFLARE_ACCOUNT_ID = "672764fb301314616907f08c99358164";

export const ENVIRONMENTS: Record<EnvironmentName, EnvironmentConfig> = {
  local: {
    environment: "local",
    authUrl: "http://localhost:8788",
    platformUrl: "http://localhost:8787",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    sandboxHostname: "sandbox.vibeeasy.dev",
    sandboxSleepAfter: "2m",
    sandboxBackupBucket: "workspace-backups-dev",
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
    sandboxBackupBucket: "workspace-backups-dev",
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
    sandboxBackupBucket: "workspace-backups-prd",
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
    sandboxBackupBucket: "workspace-backups-dev",
    ...COMMON_GITHUB,
    ...COMMON_INFRA,
    cloudflareAccountId: DEVELOPMENT_CLOUDFLARE_ACCOUNT_ID,
    appsDomain: "apps.vibeeasy.dev",
    destructiveTestsAllowed: true,
  },
};

export function getEnvironmentConfig(name: string): EnvironmentConfig {
  const raw = name?.trim().toLowerCase() || "development";
  const normalized =
    raw === "preview" ? "test" : raw === "dev" ? "development" : raw;
  const config = ENVIRONMENTS[normalized as EnvironmentName];
  if (!config) {
    const valid = Object.keys(ENVIRONMENTS).join(", ");
    throw new Error(`Unknown environment "${name}". Expected one of: ${valid}`);
  }
  return config;
}

export function getDerivedCoordinates(
  config: EnvironmentConfig,
): DerivedEnvironmentCoordinates {
  return {
    mcpResourceUrl: new URL("/mcp", config.platformUrl).toString(),
    authIssuerUrl: new URL("/api/auth", config.authUrl).toString(),
    authJwksUrl: new URL("/api/auth/jwks", config.authUrl).toString(),
  };
}
