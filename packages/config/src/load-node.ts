import { spawnSync } from 'node:child_process';
import {
  type EnvironmentConfig,
  type EnvironmentName,
  getEnvironmentConfig,
} from './environments.ts';

export const DOPPLER_PROJECT = 'platform';

export const DOPPLER_CONFIG_MAP: Record<EnvironmentName, string> = {
  development: 'dev',
  production: 'prd',
  test: 'test',
  local: 'dev_personal',
};

export function resolveDopplerConfig(
  env: EnvironmentName,
  currentDopplerConfig?: string,
  preferOps = false,
) {
  if (currentDopplerConfig) {
    if (
      env === 'development' &&
      (currentDopplerConfig === 'dev' ||
        currentDopplerConfig === 'dev_ops')
    ) {
      return currentDopplerConfig;
    }
    if (
      env === 'production' &&
      (currentDopplerConfig === 'prd' ||
        currentDopplerConfig === 'prd_ops')
    ) {
      return currentDopplerConfig;
    }
    if (env === 'test' && currentDopplerConfig === 'test') {
      return currentDopplerConfig;
    }
  }
  if (preferOps) {
    if (env === 'development') return 'dev_ops';
    if (env === 'production') return 'prd_ops';
  }
  return DOPPLER_CONFIG_MAP[env] ?? 'dev';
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
  const check = spawnSync('doppler', ['--version'], {
    stdio: 'ignore',
  });
  if (check.status !== 0) {
    console.warn(
      `⚠️ Doppler CLI not found or returned error. Proceeding with ambient environment for ${options.environment}.`,
    );
    return;
  }

  const result = spawnSync(
    'doppler',
    [
      'run',
      '--project',
      DOPPLER_PROJECT,
      '--config',
      targetConfig,
      '--',
      process.execPath,
      ...(options.nodeArgs ?? []),
      options.scriptPath,
      ...(options.args ?? [options.environment]),
    ],
    { stdio: 'inherit' },
  );

  process.exit(result.status ?? 1);
}

const ALLOWED_OS_VARS = new Set([
  'PATH',
  'HOME',
  'TMPDIR',
  'USER',
  'LOGNAME',
  'SHELL',
  'TERM',
  'LANG',
  'LC_ALL',
  'SYSTEMROOT',
  'APPDATA',
  'LOCALAPPDATA',
  'XDG_DATA_HOME',
  'XDG_CONFIG_HOME',
  'XDG_CACHE_HOME',
  'SSH_AUTH_SOCK',
  'NODE_PATH',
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
      'CONFIGURATION: Missing required auth secret: BETTER_AUTH_SECRET (expected from Doppler dev/prd)',
    );
  }
  return {
    BETTER_AUTH_SECRET: secret,
  };
}

export function buildPlatformSecretProjection(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const missing = [];
  const privateKey = sourceEnv.GITHUB_APP_PRIVATE_KEY_PKCS8?.trim();
  const sandboxSecret = sourceEnv.SANDBOX_ACCESS_SECRET?.trim();
  const templatePublishToken =
    sourceEnv.TEMPLATE_PUBLISH_TOKEN?.trim();
  const r2AccessKey =
    sourceEnv.R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID?.trim();
  const r2SecretKey =
    sourceEnv.R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY?.trim();

  if (!privateKey) missing.push('GITHUB_APP_PRIVATE_KEY_PKCS8');
  if (!sandboxSecret) missing.push('SANDBOX_ACCESS_SECRET');
  if (!templatePublishToken || templatePublishToken.length < 32)
    missing.push('TEMPLATE_PUBLISH_TOKEN (minimum 32 characters)');
  if (!r2AccessKey)
    missing.push('R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID');
  if (!r2SecretKey)
    missing.push('R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY');

  if (
    !privateKey ||
    !sandboxSecret ||
    !templatePublishToken ||
    !r2AccessKey ||
    !r2SecretKey
  ) {
    throw new Error(
      `CONFIGURATION: Missing required platform secrets: ${missing.join(', ')} (expected from Doppler dev/prd)`,
    );
  }

  return {
    GITHUB_APP_PRIVATE_KEY_PKCS8: privateKey,
    SANDBOX_ACCESS_SECRET: sandboxSecret,
    TEMPLATE_PUBLISH_TOKEN: templatePublishToken,
    R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID: r2AccessKey,
    R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY: r2SecretKey,
  };
}

export function buildTofuChildEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
  envConfig: EnvironmentConfig = getEnvironmentConfig('development'),
): Record<string, string> {
  const base = getSanitizedBaseEnv(sourceEnv);
  const cfToken = sourceEnv.CLOUDFLARE_API_TOKEN?.trim();
  const neonKey = sourceEnv.NEON_API_KEY?.trim();

  const missing = [];
  if (!cfToken) missing.push('CLOUDFLARE_API_TOKEN');
  if (!neonKey) missing.push('NEON_API_KEY');

  if (!cfToken || !neonKey) {
    throw new Error(
      `CONFIGURATION: Missing required infra operator credentials: ${missing.join(', ')} (expected from Doppler dev/prd)`,
    );
  }

  /** @type {Record<string, string>} */
  const out: Record<string, string> = {
    ...base,
    CLOUDFLARE_API_TOKEN: cfToken,
    NEON_API_KEY: neonKey,
    TF_VAR_cloudflare_account_id: envConfig.cloudflareAccountId,
    TF_VAR_neon_region_id: envConfig.neonRegionId,
    TF_VAR_backup_bucket_name: envConfig.sandboxBackupBucket,
  };
  if (sourceEnv.AWS_ACCESS_KEY_ID) {
    out.AWS_ACCESS_KEY_ID = sourceEnv.AWS_ACCESS_KEY_ID;
  }
  if (sourceEnv.AWS_SECRET_ACCESS_KEY) {
    out.AWS_SECRET_ACCESS_KEY = sourceEnv.AWS_SECRET_ACCESS_KEY;
  }
  return out;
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
