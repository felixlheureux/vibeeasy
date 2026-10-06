export type EnvironmentName = "local" | "development" | "production" | "test";

export interface EnvironmentConfig {
  readonly environment: EnvironmentName;
  readonly authUrl: string;
  readonly platformUrl: string;
  readonly dashboardUrl: string;
  readonly authServiceName: string;
  readonly platformServiceName: string;
  readonly previewDomain: string;
  readonly previewHostPrefix: string;
  readonly sandboxSleepAfter: string;
  readonly appsDomain: string;
  readonly destructiveTestsAllowed: boolean;
}

export interface DerivedEnvironmentCoordinates {
  readonly mcpResourceUrl: string;
  readonly authIssuerUrl: string;
}

export const ENVIRONMENTS: Record<EnvironmentName, EnvironmentConfig> = {
  local: {
    environment: "local",
    authUrl: "http://127.0.0.1:8788",
    platformUrl: "http://localhost:8787",
    dashboardUrl: "http://127.0.0.1:5173",
    authServiceName: "vibeeasy-auth",
    platformServiceName: "vibeeasy-platform",
    previewDomain: "sandbox.vibeeasy.dev",
    previewHostPrefix: "project-",
    sandboxSleepAfter: "10m",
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
    previewDomain: "preview.vibeeasy.dev",
    previewHostPrefix: "prj-",
    sandboxSleepAfter: "10m",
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
    previewDomain: "sandbox.vibeeasy.com",
    previewHostPrefix: "project-",
    sandboxSleepAfter: "10m",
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
    previewDomain: "preview.vibeeasy.dev",
    previewHostPrefix: "prj-",
    sandboxSleepAfter: "10m",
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
    authIssuerUrl: config.authUrl,
  };
}
