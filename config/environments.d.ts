export type EnvironmentName = "local" | "development" | "production" | "test";

export interface EnvironmentConfig {
  readonly environment: EnvironmentName;
  readonly authUrl: string;
  readonly platformUrl: string;
  readonly authServiceName: string;
  readonly platformServiceName: string;
  readonly sandboxHostname: string;
  readonly sandboxSleepAfter: string;
  readonly githubOrganization: string;
  readonly githubStarterTemplate: string;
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

export declare const ENVIRONMENTS: Record<EnvironmentName, EnvironmentConfig>;
export declare function getEnvironmentConfig(name: string): EnvironmentConfig;
export declare function getDerivedCoordinates(config: EnvironmentConfig): DerivedEnvironmentCoordinates;
