import type { EnvironmentConfig, EnvironmentName } from "./environments.d.ts";

export declare const DOPPLER_PROJECT: string;
export declare const DOPPLER_CONFIG_MAP: Record<EnvironmentName, string>;

export declare function resolveDopplerConfig(
  env: EnvironmentName,
  currentDopplerConfig?: string,
  preferOps?: boolean,
): string;

export declare function ensureDopplerEnvironment(options: {
  environment: EnvironmentName;
  scriptPath: string;
  args?: string[];
  preferOps?: boolean;
  currentEnv?: Record<string, string | undefined>;
}): void;

export declare function getSanitizedBaseEnv(
  sourceEnv?: Record<string, string | undefined>,
): Record<string, string>;

export declare function buildAuthSecretProjection(
  sourceEnv?: Record<string, string | undefined>,
): Record<string, string>;

export declare function buildPlatformSecretProjection(
  sourceEnv?: Record<string, string | undefined>,
): Record<string, string>;

export declare function buildTofuChildEnv(
  sourceEnv: Record<string, string | undefined> | undefined,
  envConfig: EnvironmentConfig,
): Record<string, string>;

export declare function buildWranglerDeployEnv(
  sourceEnv?: Record<string, string | undefined>,
): Record<string, string>;
