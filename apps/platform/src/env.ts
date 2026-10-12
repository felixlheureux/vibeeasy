import type { AuthorizationServerBinding } from "@cloudflare/workers-oauth-provider";
import {
  type QuotaPolicy,
  type RuntimeConfig,
  resolvePolicyFromEnv,
} from "@vibeeasy/config";
import type { ParsedPreviewHost, PreviewHostPrefix } from "@vibeeasy/contracts";

export type Env = Omit<Cloudflare.Env, "AUTH"> & {
  AUTH: Fetcher & AuthorizationServerBinding<{ userId: string }>;
  PLATFORM_URL?: string;
  SENTRY_PLATFORM_DSN?: string;
  PREVIEW_BASE_HOST?: string;
  PREVIEW_HOST_PREFIX?: PreviewHostPrefix;
  API_HOSTNAME?: string;
  PROJECT_PREVIEW?: ParsedPreviewHost;
  QUOTA_POLICY?: QuotaPolicy;
  RUNTIME_CONFIG?: RuntimeConfig;
  PRODUCTION_D1_API_TOKEN?: string;
  VIBEEASY_APP_AUTH_ROOT_SECRET?: string;
  PRODUCTION_WFP_API_TOKEN?: string;
  VIBEEASY_DISPATCH_NAMESPACE?: string;
} & Partial<
    Record<keyof typeof import("@vibeeasy/config").POLICY_ENV_KEYS, string>
  >;

const configCache = new WeakMap<
  object,
  { quota: QuotaPolicy; runtime: RuntimeConfig }
>();

function getPolicyConfig(env: Env): {
  quota: QuotaPolicy;
  runtime: RuntimeConfig;
} {
  let config = configCache.get(env);
  if (!config) {
    config = resolvePolicyFromEnv(env as unknown as Record<string, unknown>);
    configCache.set(env, config);
  }
  return config;
}

export function getQuotaPolicy(env: Env): QuotaPolicy {
  return env.QUOTA_POLICY ?? getPolicyConfig(env).quota;
}

export function getRuntimeConfig(env: Env): RuntimeConfig {
  return env.RUNTIME_CONFIG ?? getPolicyConfig(env).runtime;
}
