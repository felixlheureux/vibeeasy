import type { BetaPolicy, ParsedPreviewHost } from "@vibeeasy/protocol";
import { resolveBetaPolicyFromEnv } from "@vibeeasy/protocol";

export type Env = Cloudflare.Env & {
  PLATFORM_URL?: string;
  PREVIEW_BASE_HOST?: string;
  API_HOSTNAME?: string;
  PROJECT_PREVIEW?: ParsedPreviewHost;
  BETA_POLICY?: BetaPolicy;
  BETA_QUOTA_MAX_PROJECTS_PER_WORKSPACE?: string;
  BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT?: string;
  BETA_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER?: string;
  BETA_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS?: string;
  BETA_QUOTA_BROWSER_MAX_SESSION_DURATION_MS?: string;
  BETA_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT?: string;
  BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT?: string;
  BETA_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER?: string;
  BETA_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS?: string;
  BETA_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES?: string;
  BETA_QUOTA_WORKSPACE_MAX_OUTPUT_LINES?: string;
  BETA_QUOTA_DEV_SERVER_READY_TIMEOUT_MS?: string;
  BETA_QUOTA_PNPM_INSTALL_TIMEOUT_MS?: string;
  BETA_QUOTA_GIT_OPERATION_TIMEOUT_MS?: string;
  BETA_QUOTA_MAX_SNAPSHOT_BYTES?: string;
  BETA_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS?: string;
  BETA_QUOTA_MIN_OPERATION_HEADROOM_MS?: string;
};

const policyCache = new WeakMap<object, BetaPolicy>();

/**
 * Access the authoritative, typed closed-beta safety policy.
 * Resolves once per Env instance and memoizes.
 */
export function getBetaPolicy(env: Env): BetaPolicy {
  if (env.BETA_POLICY) {
    return env.BETA_POLICY;
  }
  const envObj = env as object;
  const cached = policyCache.get(envObj);
  if (cached) {
    return cached;
  }
  const resolved = resolveBetaPolicyFromEnv(
    env as unknown as Record<string, unknown>,
  );
  policyCache.set(envObj, resolved);
  return resolved;
}
