export type EnvironmentName = "local" | "development" | "production" | "test";

export interface EnvironmentConfig {
  readonly environment: EnvironmentName;
  readonly authUrl: string;
  readonly platformUrl: string;
  readonly dashboardUrl: string;
  readonly authServiceName: string;
  readonly platformServiceName: string;
  readonly sandboxHostname: string;
  readonly previewHostPrefix: string;
  readonly sandboxSleepAfter: string;
  readonly githubOrganization: string;
  readonly appsDomain: string;
  readonly destructiveTestsAllowed: boolean;
}

export interface DerivedEnvironmentCoordinates {
  readonly mcpResourceUrl: string;
  readonly authIssuerUrl: string;
  readonly authJwksUrl: string;
}

const GITHUB_ORGANIZATION = "vibeeasy";

export const ENVIRONMENTS: Record<EnvironmentName, EnvironmentConfig> = {
  local: {
    environment: "local",
    authUrl: "http://localhost:8788",
    platformUrl: "http://localhost:8787",
    dashboardUrl: "http://localhost:5173",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    sandboxHostname: "sandbox.vibeeasy.dev",
    previewHostPrefix: "project-",
    sandboxSleepAfter: "2m",
    githubOrganization: GITHUB_ORGANIZATION,
    appsDomain: "apps.localhost",
    destructiveTestsAllowed: true,
  },
  development: {
    environment: "development",
    authUrl: "https://auth-dev.vibeeasy.dev",
    platformUrl: "https://api-dev.vibeeasy.dev",
    dashboardUrl: "https://dash.vibeeasy.dev",
    authServiceName: "auth-dev",
    platformServiceName: "api-dev",
    sandboxHostname: "vibeeasy.dev",
    previewHostPrefix: "p-",
    sandboxSleepAfter: "2m",
    githubOrganization: GITHUB_ORGANIZATION,
    appsDomain: "apps.vibeeasy.dev",
    destructiveTestsAllowed: true,
  },
  production: {
    environment: "production",
    authUrl: "https://auth.vibeeasy.com",
    platformUrl: "https://api.vibeeasy.com",
    dashboardUrl: "https://dash.vibeeasy.dev",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    sandboxHostname: "sandbox.vibeeasy.com",
    previewHostPrefix: "project-",
    sandboxSleepAfter: "2m",
    githubOrganization: GITHUB_ORGANIZATION,
    appsDomain: "apps.vibeeasy.com",
    destructiveTestsAllowed: false,
  },
  test: {
    environment: "test",
    authUrl: "https://auth-dev.vibeeasy.dev",
    platformUrl: "https://api-dev.vibeeasy.dev",
    dashboardUrl: "https://dash.vibeeasy.dev",
    authServiceName: "auth-dev",
    platformServiceName: "api-dev",
    sandboxHostname: "vibeeasy.dev",
    previewHostPrefix: "p-",
    sandboxSleepAfter: "2m",
    githubOrganization: GITHUB_ORGANIZATION,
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
