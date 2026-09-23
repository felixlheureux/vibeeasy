// @ts-check
import { spawnSync } from "node:child_process";
import { getEnvironmentConfig } from "./environments.js";

export const DOPPLER_PROJECT = "platform";

/** @type {Record<import("./environments.d.ts").EnvironmentName, string>} */
export const DOPPLER_CONFIG_MAP = {
  development: "dev",
  production: "prd",
  test: "test",
  local: "dev_personal",
};

/**
 * @param {import("./environments.d.ts").EnvironmentName} env
 * @param {string} [currentDopplerConfig]
 * @returns {string}
 */
export function resolveDopplerConfig(env, currentDopplerConfig, preferOps = false) {
  if (currentDopplerConfig) {
    if (env === "development" && (currentDopplerConfig === "dev" || currentDopplerConfig === "dev_ops")) {
      return currentDopplerConfig;
    }
    if (env === "production" && (currentDopplerConfig === "prd" || currentDopplerConfig === "prd_ops")) {
      return currentDopplerConfig;
    }
    if (env === "test" && currentDopplerConfig === "test") {
      return currentDopplerConfig;
    }
  }
  if (preferOps) {
    if (env === "development") return "dev_ops";
    if (env === "production") return "prd_ops";
  }
  return DOPPLER_CONFIG_MAP[env] ?? "dev";
}

/**
 * @param {{
 *   environment: import("./environments.d.ts").EnvironmentName;
 *   scriptPath: string;
 *   args?: string[];
 *   preferOps?: boolean;
 *   currentEnv?: Record<string, string | undefined>;
 * }} options
 */
export function ensureDopplerEnvironment(options) {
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
  const check = spawnSync("doppler", ["--version"], { stdio: "ignore" });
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

/**
 * @param {Record<string, string | undefined>} [sourceEnv]
 * @returns {Record<string, string>}
 */
export function getSanitizedBaseEnv(sourceEnv = process.env) {
  /** @type {Record<string, string>} */
  const clean = {};
  for (const key of Object.keys(sourceEnv)) {
    if (ALLOWED_OS_VARS.has(key) && sourceEnv[key]) {
      clean[key] = sourceEnv[key];
    }
  }
  return clean;
}

/**
 * @param {Record<string, string | undefined>} [sourceEnv]
 * @returns {Record<string, string>}
 */
export function buildAuthSecretProjection(sourceEnv = process.env) {
  const secret = sourceEnv.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "CONFIGURATION: Missing required auth secret: BETTER_AUTH_SECRET (expected from Doppler dev/prd)",
    );
  }
  return {
    BETTER_AUTH_SECRET: secret,
  };
}

/**
 * @param {Record<string, string | undefined>} [sourceEnv]
 * @returns {Record<string, string>}
 */
export function buildPlatformSecretProjection(sourceEnv = process.env) {
  const missing = [];
  const privateKey = sourceEnv.GITHUB_APP_PRIVATE_KEY_PKCS8?.trim();
  const sandboxSecret = sourceEnv.SANDBOX_ACCESS_SECRET?.trim();

  if (!privateKey) missing.push("GITHUB_APP_PRIVATE_KEY_PKCS8");
  if (!sandboxSecret) missing.push("SANDBOX_ACCESS_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `CONFIGURATION: Missing required platform secrets: ${missing.join(", ")} (expected from Doppler dev/prd)`,
    );
  }

  return {
    GITHUB_APP_PRIVATE_KEY_PKCS8: /** @type {string} */ (privateKey),
    SANDBOX_ACCESS_SECRET: /** @type {string} */ (sandboxSecret),
  };
}

/**
 * @param {Record<string, string | undefined>} [sourceEnv]
 * @param {import("./environments.d.ts").EnvironmentConfig} [envConfig]
 * @returns {Record<string, string>}
 */
export function buildTofuChildEnv(sourceEnv = process.env, envConfig = getEnvironmentConfig("development")) {
  const base = getSanitizedBaseEnv(sourceEnv);
  const cfToken = sourceEnv.CLOUDFLARE_API_TOKEN?.trim();
  const neonKey = sourceEnv.NEON_API_KEY?.trim();

  const missing = [];
  if (!cfToken) missing.push("CLOUDFLARE_API_TOKEN");
  if (!neonKey) missing.push("NEON_API_KEY");

  if (missing.length > 0) {
    throw new Error(
      `CONFIGURATION: Missing required infra operator credentials: ${missing.join(", ")} (expected from Doppler dev/prd)`,
    );
  }

  /** @type {Record<string, string>} */
  const out = {
    ...base,
    CLOUDFLARE_API_TOKEN: /** @type {string} */ (cfToken),
    NEON_API_KEY: /** @type {string} */ (neonKey),
    TF_VAR_cloudflare_account_id: envConfig.cloudflareAccountId,
    TF_VAR_neon_region_id: envConfig.neonRegionId,
  };
  if (sourceEnv.AWS_ACCESS_KEY_ID) {
    out.AWS_ACCESS_KEY_ID = sourceEnv.AWS_ACCESS_KEY_ID;
  }
  if (sourceEnv.AWS_SECRET_ACCESS_KEY) {
    out.AWS_SECRET_ACCESS_KEY = sourceEnv.AWS_SECRET_ACCESS_KEY;
  }
  return out;
}

/**
 * @param {Record<string, string | undefined>} [sourceEnv]
 * @returns {Record<string, string>}
 */
export function buildWranglerDeployEnv(sourceEnv = process.env) {
  const base = getSanitizedBaseEnv(sourceEnv);
  /** @type {Record<string, string>} */
  const out = { ...base };
  if (sourceEnv.CLOUDFLARE_API_TOKEN) {
    out.CLOUDFLARE_API_TOKEN = sourceEnv.CLOUDFLARE_API_TOKEN;
  }
  if (sourceEnv.CLOUDFLARE_ACCOUNT_ID) {
    out.CLOUDFLARE_ACCOUNT_ID = sourceEnv.CLOUDFLARE_ACCOUNT_ID;
  }
  return out;
}
