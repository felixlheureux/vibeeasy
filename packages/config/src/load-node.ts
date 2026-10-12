import { spawnSync } from "node:child_process";
import {
  type EnvironmentConfig,
  type EnvironmentName,
  getEnvironmentConfig,
} from "./environments.ts";
import { validateAppAuthRootSecret } from "./generated-app-auth.ts";

export const DOPPLER_PROJECT = "platform";

export const DOPPLER_CONFIG_MAP: Record<EnvironmentName, string> = {
  development: "dev",
  production: "prd",
  test: "test",
  local: "dev_personal",
};

export function resolveDopplerConfig(
  env: EnvironmentName,
  currentDopplerConfig?: string,
  preferOps = false,
) {
  if (preferOps) {
    if (env === "development") return "dev_ops";
    if (env === "production") return "prd_ops";
  }
  if (currentDopplerConfig) {
    if (
      env === "development" &&
      (currentDopplerConfig === "dev" || currentDopplerConfig === "dev_ops")
    ) {
      return currentDopplerConfig;
    }
    if (
      env === "production" &&
      (currentDopplerConfig === "prd" || currentDopplerConfig === "prd_ops")
    ) {
      return currentDopplerConfig;
    }
    if (env === "test" && currentDopplerConfig === "test") {
      return currentDopplerConfig;
    }
  }
  return DOPPLER_CONFIG_MAP[env] ?? "dev";
}

export function ensureDopplerEnvironment(options: {
  environment: EnvironmentName;
  scriptPath: string;
  args?: string[];
  nodeArgs?: string[];
  preferOps?: boolean;
  currentEnv?: NodeJS.ProcessEnv;
}) {
  const currentEnv = options.currentEnv ?? process.env;
  const targetConfig = resolveDopplerConfig(
    options.environment,
    currentEnv.DOPPLER_CONFIG,
    options.preferOps,
  );

  if (currentEnv.DOPPLER_CONFIG === targetConfig) {
    return;
  }

  // Check if Doppler CLI is installed
  const check = spawnSync("doppler", ["--version"], {
    stdio: "ignore",
  });
  if (check.status !== 0) {
    console.warn(
      `⚠️ Doppler CLI not found or returned error. Proceeding with ambient environment for ${options.environment}.`,
    );
    return;
  }

  const result = spawnSync(
    "doppler",
    [
      "run",
      "--project",
      DOPPLER_PROJECT,
      "--config",
      targetConfig,
      "--",
      process.execPath,
      ...(options.nodeArgs ?? []),
      options.scriptPath,
      ...(options.args ?? [options.environment]),
    ],
    { stdio: "inherit" },
  );

  process.exit(result.status ?? 1);
}

const ALLOWED_OS_VARS = new Set([
  "PATH",
  "HOME",
  "TMPDIR",
  "USER",
  "LOGNAME",
  "SHELL",
  "TERM",
  "LANG",
  "LC_ALL",
  "SYSTEMROOT",
  "APPDATA",
  "LOCALAPPDATA",
  "XDG_DATA_HOME",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  "SSH_AUTH_SOCK",
  "NODE_PATH",
]);

export function getSanitizedBaseEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  /** @type {Record<string, string>} */
  const clean: Record<string, string> = {};
  for (const key of Object.keys(sourceEnv)) {
    if (ALLOWED_OS_VARS.has(key) && sourceEnv[key]) {
      clean[key] = sourceEnv[key];
    }
  }
  return clean;
}

export function buildAuthSecretProjection(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const secret = sourceEnv.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "CONFIGURATION: Missing required auth secret: BETTER_AUTH_SECRET (expected from Doppler dev/prd)",
    );
  }
  return {
    BETTER_AUTH_SECRET: secret,
    ...(sourceEnv.SENTRY_AUTH_DSN?.trim()
      ? { SENTRY_AUTH_DSN: sourceEnv.SENTRY_AUTH_DSN.trim() }
      : {}),
  };
}

export function buildPlatformSecretProjection(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const missing = [];
  const sandboxSecret = sourceEnv.SANDBOX_ACCESS_SECRET?.trim();

  if (!sandboxSecret) missing.push("SANDBOX_ACCESS_SECRET");
  if (!sandboxSecret) {
    throw new Error(
      `CONFIGURATION: Missing required platform secrets: ${missing.join(", ")} (expected from Doppler dev/prd)`,
    );
  }

  return {
    SANDBOX_ACCESS_SECRET: sandboxSecret,
    ...(sourceEnv.SENTRY_PLATFORM_DSN?.trim()
      ? { SENTRY_PLATFORM_DSN: sourceEnv.SENTRY_PLATFORM_DSN.trim() }
      : {}),
    ...(sourceEnv.VIBEEASY_APP_AUTH_ROOT_SECRET !== undefined
      ? {
          VIBEEASY_APP_AUTH_ROOT_SECRET: validateAppAuthRootSecret(
            sourceEnv.VIBEEASY_APP_AUTH_ROOT_SECRET,
          ),
        }
      : {}),
    // TODO: Replace development Doppler references to CLOUDFLARE_API_TOKEN
    // for PRODUCTION_WFP_API_TOKEN and PRODUCTION_D1_API_TOKEN with scoped tokens.
    ...(sourceEnv.PRODUCTION_WFP_API_TOKEN?.trim()
      ? { PRODUCTION_WFP_API_TOKEN: sourceEnv.PRODUCTION_WFP_API_TOKEN.trim() }
      : {}),
    ...(sourceEnv.PRODUCTION_D1_API_TOKEN?.trim()
      ? { PRODUCTION_D1_API_TOKEN: sourceEnv.PRODUCTION_D1_API_TOKEN.trim() }
      : {}),
  };
}

export function buildTofuChildEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
  envConfig: EnvironmentConfig = getEnvironmentConfig("development"),
): Record<string, string> {
  const base = getSanitizedBaseEnv(sourceEnv);
  const cfToken = sourceEnv.CLOUDFLARE_API_TOKEN?.trim();
  const neonKey = sourceEnv.NEON_API_KEY?.trim();
  const accountId = requiredCoordinate(
    sourceEnv,
    "CLOUDFLARE_ACCOUNT_ID",
    /^[0-9a-f]{32}$/i,
  );
  const neonRegionId = requiredCoordinate(
    sourceEnv,
    "NEON_REGION_ID",
    /^[a-z0-9-]+$/,
  );

  const missing = [];
  if (!cfToken) missing.push("CLOUDFLARE_API_TOKEN");
  if (!neonKey) missing.push("NEON_API_KEY");

  if (!cfToken || !neonKey) {
    throw new Error(
      `CONFIGURATION: Missing required infra operator credentials: ${missing.join(", ")} (expected from Doppler dev/prd)`,
    );
  }

  /** @type {Record<string, string>} */
  const out: Record<string, string> = {
    ...base,
    CLOUDFLARE_API_TOKEN: cfToken,
    NEON_API_KEY: neonKey,
    TF_VAR_cloudflare_account_id: accountId,
    TF_VAR_neon_region_id: neonRegionId,
  };

  // Project zone-level infra coordinates when the environment owns a zone
  if (envConfig.environment === "development") {
    out.AWS_ENDPOINT_URL_S3 = `https://${accountId}.r2.cloudflarestorage.com`;
    out.TF_VAR_cloudflare_zone_id = requiredCoordinate(
      sourceEnv,
      "CLOUDFLARE_ZONE_ID",
      /^[0-9a-f]{32}$/i,
    );
    out.TF_VAR_enable_preview_routing = "true";
    out.TF_VAR_auth_hostname = new URL(envConfig.authUrl).hostname;
    out.TF_VAR_platform_hostname = new URL(envConfig.platformUrl).hostname;
    out.TF_VAR_preview_base_hostname = envConfig.previewDomain;
    out.TF_VAR_apps_domain = envConfig.appsDomain;
    out.TF_VAR_enable_apps_routing = "true";
  }

  if (sourceEnv.AWS_ACCESS_KEY_ID) {
    out.AWS_ACCESS_KEY_ID = sourceEnv.AWS_ACCESS_KEY_ID;
  }
  if (sourceEnv.AWS_SECRET_ACCESS_KEY) {
    out.AWS_SECRET_ACCESS_KEY = sourceEnv.AWS_SECRET_ACCESS_KEY;
  }
  return out;
}

export function requiredCoordinate(
  sourceEnv: NodeJS.ProcessEnv,
  key: string,
  pattern: RegExp,
): string {
  const value = sourceEnv[key]?.trim();
  if (!value || !pattern.test(value)) {
    throw new Error(
      `CONFIGURATION: Missing or invalid ${key} (expected from Doppler)`,
    );
  }
  return value;
}

export function buildWranglerDeployEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const base = getSanitizedBaseEnv(sourceEnv);
  /** @type {Record<string, string>} */
  const out: Record<string, string> = { ...base };
  if (sourceEnv.CLOUDFLARE_API_TOKEN) {
    out.CLOUDFLARE_API_TOKEN = sourceEnv.CLOUDFLARE_API_TOKEN;
  }
  if (sourceEnv.CLOUDFLARE_ACCOUNT_ID) {
    out.CLOUDFLARE_ACCOUNT_ID = sourceEnv.CLOUDFLARE_ACCOUNT_ID;
  }
  return out;
}

/** Mandatory before any explicit server deployment; this projection never reaches Wrangler. */
export function buildSentryUploadEnv(
  service: "auth" | "platform" | "control_panel",
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const dsnKey = `SENTRY_${service.toUpperCase()}_DSN`;
  const dsn = sourceEnv[dsnKey]?.trim();
  let url: URL;
  try {
    url = new URL(dsn ?? "");
    if (
      url.protocol !== "https:" ||
      !url.username ||
      !/^\w+$/.test(url.username) ||
      url.password ||
      !/^\/[0-9]+$/.test(url.pathname) ||
      url.search ||
      url.hash
    )
      throw new Error();
  } catch {
    throw new Error(`CONFIGURATION: Missing or invalid ${dsnKey}`);
  }
  const token = sourceEnv.SENTRY_AUTH_TOKEN?.trim();
  if (!token) throw new Error("CONFIGURATION: Missing SENTRY_AUTH_TOKEN");
  const projectKey = `SENTRY_${service.toUpperCase()}_PROJECT`;
  return {
    ...getSanitizedBaseEnv(sourceEnv),
    SENTRY_AUTH_TOKEN: token,
    SENTRY_ORG: requiredCoordinate(
      sourceEnv,
      "SENTRY_ORG",
      /^[a-z0-9][a-z0-9_-]*$/,
    ),
    SENTRY_PROJECT: requiredCoordinate(
      sourceEnv,
      projectKey,
      /^[a-z0-9][a-z0-9_-]*$/,
    ),
  };
}

export function assertSeparateServerSentryProjects(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): void {
  const auth = new URL(sourceEnv.SENTRY_AUTH_DSN ?? "");
  const platform = new URL(sourceEnv.SENTRY_PLATFORM_DSN ?? "");
  if (
    (auth.host === platform.host && auth.pathname === platform.pathname) ||
    sourceEnv.SENTRY_AUTH_PROJECT === sourceEnv.SENTRY_PLATFORM_PROJECT
  )
    throw new Error(
      "CONFIGURATION: Auth and Platform require separate Sentry projects/DSNs",
    );
}

export function buildSentryVerificationEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const token = sourceEnv.SENTRY_VERIFICATION_TOKEN?.trim();
  if (!token)
    throw new Error("CONFIGURATION: Missing SENTRY_VERIFICATION_TOKEN");
  return {
    ...getSanitizedBaseEnv(sourceEnv),
    SENTRY_VERIFICATION_TOKEN: token,
    SENTRY_ORG: requiredCoordinate(
      sourceEnv,
      "SENTRY_ORG",
      /^[a-z0-9][a-z0-9_-]*$/,
    ),
    SENTRY_AUTH_PROJECT: requiredCoordinate(
      sourceEnv,
      "SENTRY_AUTH_PROJECT",
      /^[a-z0-9][a-z0-9_-]*$/,
    ),
    SENTRY_PLATFORM_PROJECT: requiredCoordinate(
      sourceEnv,
      "SENTRY_PLATFORM_PROJECT",
      /^[a-z0-9][a-z0-9_-]*$/,
    ),
  };
}
