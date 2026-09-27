import {
  buildAuthSecretProjection,
  buildPlatformSecretProjection,
  buildTofuChildEnv,
  buildWranglerDeployEnv,
  getEnvironmentConfig,
  resolveDopplerConfig,
} from '@vibeeasy/config';
import { describe, expect, it } from 'vitest';

describe('configuration projections and allowlisting', () => {
  const dummySecrets = {
    BETTER_AUTH_SECRET: 'test-auth-secret-12345678901234567890',
    GITHUB_APP_PRIVATE_KEY_PKCS8:
      '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----',
    SANDBOX_ACCESS_SECRET: 'test-sandbox-access-secret-12345',
    TEMPLATE_PUBLISH_TOKEN: 'test-template-publication-token-12345',
    R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID: 'test-r2-access-key',
    R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY: 'test-r2-secret-key',
    CLOUDFLARE_API_TOKEN: 'test-cf-token-12345',
    NEON_API_KEY: 'test-neon-key-12345',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/test',
    PATH: '/bin:/usr/bin',
    HOME: '/home/test',
    SECRET_ACCIDENTAL_LEAK: 'do-not-forward-me',
  };

  it('builds auth secret projection with only auth-owned secrets', () => {
    const projected = buildAuthSecretProjection(dummySecrets);
    expect(projected).toEqual({
      BETTER_AUTH_SECRET: 'test-auth-secret-12345678901234567890',
    });
    expect(
      (projected as Record<string, string>)
        .GITHUB_APP_PRIVATE_KEY_PKCS8,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).SANDBOX_ACCESS_SECRET,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).CLOUDFLARE_API_TOKEN,
    ).toBeUndefined();
  });

  it('throws when auth secret is missing', () => {
    expect(() => buildAuthSecretProjection({})).toThrow(
      /Missing required auth secret/,
    );
  });

  it('builds platform secret projection with only canonical platform-owned secrets', () => {
    const projected = buildPlatformSecretProjection(dummySecrets);
    expect(projected).toEqual({
      GITHUB_APP_PRIVATE_KEY_PKCS8:
        '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----',
      SANDBOX_ACCESS_SECRET: 'test-sandbox-access-secret-12345',
      TEMPLATE_PUBLISH_TOKEN: 'test-template-publication-token-12345',
      R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID: 'test-r2-access-key',
      R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY: 'test-r2-secret-key',
    });
    expect(
      (projected as Record<string, string>).BETTER_AUTH_SECRET,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).CLOUDFLARE_API_TOKEN,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).R2_ACCESS_KEY_ID,
    ).toBeUndefined();
    expect(
      (projected as Record<string, string>).R2_SECRET_ACCESS_KEY,
    ).toBeUndefined();
  });

  it('requires canonical workspace-backup R2 credentials', () => {
    const {
      R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID,
      R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY,
      ...withoutScopedKeys
    } = dummySecrets;
    expect(R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID).toBeDefined();
    expect(R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY).toBeDefined();
    expect(() =>
      buildPlatformSecretProjection({
        ...withoutScopedKeys,
        R2_ACCESS_KEY_ID: 'generic-key',
        R2_SECRET_ACCESS_KEY: 'generic-secret',
      }),
    ).toThrow(/R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID/);
  });

  it('throws when platform secrets are missing', () => {
    expect(() => buildPlatformSecretProjection({})).toThrow(
      /Missing required platform secrets/,
    );
  });

  it('builds sanitized OpenTofu environment containing only essentials and tofu vars', () => {
    const envConfig = getEnvironmentConfig('development');
    const tofuEnv = buildTofuChildEnv(dummySecrets, envConfig);

    expect(tofuEnv.PATH).toBe('/bin:/usr/bin');
    expect(tofuEnv.HOME).toBe('/home/test');
    expect(tofuEnv.CLOUDFLARE_API_TOKEN).toBe('test-cf-token-12345');
    expect(tofuEnv.NEON_API_KEY).toBe('test-neon-key-12345');
    expect(tofuEnv.TF_VAR_cloudflare_account_id).toBe(
      envConfig.cloudflareAccountId,
    );
    expect(tofuEnv.TF_VAR_neon_region_id).toBe(
      envConfig.neonRegionId,
    );
    expect(tofuEnv.TF_VAR_backup_bucket_name).toBe(
      envConfig.sandboxBackupBucket,
    );

    // Verify secrets are NOT leaked to OpenTofu
    expect(tofuEnv.BETTER_AUTH_SECRET).toBeUndefined();
    expect(tofuEnv.GITHUB_APP_PRIVATE_KEY_PKCS8).toBeUndefined();
    expect(tofuEnv.SANDBOX_ACCESS_SECRET).toBeUndefined();
    expect(tofuEnv.TEMPLATE_PUBLISH_TOKEN).toBeUndefined();
    expect(tofuEnv.SECRET_ACCIDENTAL_LEAK).toBeUndefined();
  });

  it('builds Wrangler deploy environment without leaking sibling secrets', () => {
    const wranglerEnv = buildWranglerDeployEnv(dummySecrets);
    expect(wranglerEnv.PATH).toBe('/bin:/usr/bin');
    expect(wranglerEnv.CLOUDFLARE_API_TOKEN).toBe(
      'test-cf-token-12345',
    );
    expect(wranglerEnv.BETTER_AUTH_SECRET).toBeUndefined();
    expect(wranglerEnv.GITHUB_APP_PRIVATE_KEY_PKCS8).toBeUndefined();
    expect(wranglerEnv.SANDBOX_ACCESS_SECRET).toBeUndefined();
    expect(wranglerEnv.TEMPLATE_PUBLISH_TOKEN).toBeUndefined();
  });

  it('resolves Doppler configuration correctly', () => {
    expect(resolveDopplerConfig('development')).toBe('dev');
    expect(resolveDopplerConfig('production')).toBe('prd');
    expect(resolveDopplerConfig('test')).toBe('test');
    expect(resolveDopplerConfig('local')).toBe('dev_personal');
    // Respects dev_ops alias if provided
    expect(resolveDopplerConfig('development', 'dev_ops')).toBe(
      'dev_ops',
    );
    // Respects preferOps flag
    expect(resolveDopplerConfig('development', undefined, true)).toBe(
      'dev_ops',
    );
    expect(resolveDopplerConfig('production', undefined, true)).toBe(
      'prd_ops',
    );
  });
});
