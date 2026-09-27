export type ConfigKeyKind =
  | "secret"
  | "public_config"
  | "operator_credential"
  | "local_credential"
  | "test_credential"
  | "derived";

export type ConfigSource =
  | "doppler"
  | "git"
  | "ci_bootstrap"
  | "opentofu"
  | "git_sha"
  | "provider";

export type ConfigOwner =
  | "auth"
  | "platform"
  | "local_db"
  | "infra"
  | "deploy"
  | "cloud_test"
  | "ci_bootstrap";

export type ConfigDestination =
  | "auth_secret"
  | "auth_var"
  | "platform_secret"
  | "platform_var"
  | "dispatch_var"
  | "wrangler_binding"
  | "tofu_env"
  | "tooling_env"
  | "cloud_test_config"
  | "ci_bootstrap_only";

export interface ConfigKeyDefinition {
  readonly key: string;
  readonly kind: ConfigKeyKind;
  readonly source: ConfigSource;
  readonly owner: ConfigOwner;
  readonly destinations: readonly ConfigDestination[];
  readonly forbiddenDestinations?: readonly string[];
  readonly description: string;
}

export const CONFIG_CONTRACT: readonly ConfigKeyDefinition[] = [
  // 1. Secrets (Doppler)
  {
    key: "BETTER_AUTH_SECRET",
    kind: "secret",
    source: "doppler",
    owner: "auth",
    destinations: ["auth_secret"],
    forbiddenDestinations: ["platform", "cloud_test", "infra", "dispatch"],
    description:
      "Session and token signing secret for Better Auth issuer Worker",
  },
  {
    key: "GITHUB_APP_PRIVATE_KEY_PKCS8",
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "cloud_test", "infra", "dispatch"],
    description:
      "PKCS#8 private key for Platform Worker to authenticate with GitHub App",
  },
  {
    key: "SANDBOX_ACCESS_SECRET",
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "cloud_test", "infra", "dispatch"],
    description:
      "HMAC signing secret for issuing and validating Sandbox preview tokens",
  },
  {
    key: "TEMPLATE_PUBLISH_TOKEN",
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret", "tooling_env"],
    forbiddenDestinations: ["auth", "dispatch", "cloud_test", "infra"],
    description:
      "Operator-only token for explicit template snapshot publication",
  },
  {
    key: "R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID",
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "dispatch", "cloud_test", "infra"],
    description:
      "Bucket-scoped R2 object read/write access key for Sandbox backups",
  },
  {
    key: "R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY",
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "dispatch", "cloud_test", "infra"],
    description:
      "Bucket-scoped R2 object read/write secret for Sandbox backups",
  },

  // 2. Operator Credentials (Doppler)
  {
    key: "CLOUDFLARE_API_TOKEN",
    kind: "operator_credential",
    source: "doppler",
    owner: "deploy",
    destinations: ["tooling_env", "tofu_env"],
    forbiddenDestinations: ["auth", "platform", "dispatch"],
    description:
      "Cloudflare API token for Wrangler deployments and OpenTofu infrastructure",
  },
  {
    key: "NEON_API_KEY",
    kind: "operator_credential",
    source: "doppler",
    owner: "infra",
    destinations: ["tofu_env"],
    forbiddenDestinations: ["auth", "platform", "cloud_test", "dispatch"],
    description:
      "Neon management API key for OpenTofu project/branch provisioning",
  },

  // 3. Local Database Credential (Doppler personal/local)
  {
    key: "DATABASE_URL",
    kind: "local_credential",
    source: "doppler",
    owner: "local_db",
    destinations: ["tooling_env"],
    forbiddenDestinations: ["auth", "platform", "dispatch"],
    description:
      "Direct PostgreSQL connection URI for local Drizzle migrations or Hyperdrive local proxy",
  },

  // 4. Test Credentials (Doppler test)
  {
    key: "VIBEEASY_CLOUD_TEST_DATABASE_URL",
    kind: "test_credential",
    source: "doppler",
    owner: "cloud_test",
    destinations: ["cloud_test_config"],
    forbiddenDestinations: ["auth", "platform", "infra", "dispatch"],
    description:
      "Direct PostgreSQL connection URI for cloud acceptance fixture setup and cleanup",
  },
  {
    key: "VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN",
    kind: "test_credential",
    source: "doppler",
    owner: "cloud_test",
    destinations: ["cloud_test_config"],
    forbiddenDestinations: ["auth", "platform", "infra", "dispatch"],
    description:
      "Cloudflare API token for cloud acceptance Container inspection and temporary cleanup-Worker deploy/delete",
  },
  {
    key: "VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID",
    kind: "test_credential",
    source: "doppler",
    owner: "cloud_test",
    destinations: ["cloud_test_config"],
    forbiddenDestinations: ["auth", "platform", "infra", "dispatch"],
    description:
      "Cloudflare Container application UUID used for cloud test assertion/cleanup",
  },
  {
    key: "VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8",
    kind: "test_credential",
    source: "doppler",
    owner: "cloud_test",
    destinations: ["cloud_test_config"],
    forbiddenDestinations: ["auth", "platform", "infra", "dispatch"],
    description:
      "GitHub App PKCS#8 private key for cloud acceptance repository assertions/cleanup",
  },

  // 5. Public / Safe Configuration (Committed Git Config)
  {
    key: "BETTER_AUTH_URL",
    kind: "public_config",
    source: "git",
    owner: "auth",
    destinations: ["auth_var", "platform_var", "cloud_test_config"],
    description: "Canonical public origin for the Auth Worker",
  },
  {
    key: "PLATFORM_URL",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "cloud_test_config"],
    description: "Canonical public origin for the Platform Worker",
  },
  {
    key: "SANDBOX_HOSTNAME",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Hostname for Sandbox preview routing",
  },
  {
    key: "SANDBOX_SLEEP_AFTER",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Duration before idle development containers are paused",
  },
  {
    key: "BACKUP_BUCKET_NAME",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Dedicated Sandbox backup R2 bucket name",
  },
  {
    key: "GITHUB_ORGANIZATION",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "cloud_test_config"],
    description: "GitHub organization owning customer managed repositories",
  },
  {
    key: "GITHUB_APP_ID",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "cloud_test_config"],
    description: "Numeric application ID of the VibeEasy GitHub App",
  },
  {
    key: "GITHUB_APP_INSTALLATION_ID",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "cloud_test_config"],
    description:
      "Installation ID of the GitHub App in the VibeEasy organization",
  },
  {
    key: "CLOUDFLARE_ACCOUNT_ID",
    kind: "public_config",
    source: "git",
    owner: "infra",
    destinations: ["tofu_env", "cloud_test_config"],
    description: "Cloudflare account ID coordinate",
  },
  {
    key: "NEON_REGION_ID",
    kind: "public_config",
    source: "git",
    owner: "infra",
    destinations: ["tofu_env"],
    description: "Neon cloud region identifier",
  },
  {
    key: "VIBEEASY_APPS_DOMAIN",
    kind: "public_config",
    source: "git",
    owner: "deploy",
    destinations: ["dispatch_var"],
    description: "Base domain for deployed customer applications",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Maximum retained projects per ownership workspace",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Maximum concurrent active browser sessions per project",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Maximum concurrent active browser sessions per user",
  },
  {
    key: "VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description:
      "Maximum execution timeout in milliseconds for workspace commands",
  },
  {
    key: "VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description:
      "Maximum bytes collected from command stdout/stderr before truncation",
  },

  {
    key: "VIBEEASY_QUOTA_BROWSER_SESSION_IDLE_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_BROWSER_MAX_SESSION_DURATION_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_ACTIVE_DEPLOYMENTS_PER_PROJECT",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_PROJECT",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_QUEUED_DEPLOYMENTS_PER_USER",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_LINES",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_DEV_SERVER_READY_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_PNPM_INSTALL_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_GIT_OPERATION_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_MAX_SNAPSHOT_BYTES",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_DEFAULT_OPERATION_TIMEOUT_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },
  {
    key: "VIBEEASY_QUOTA_MIN_OPERATION_HEADROOM_MS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description: "Optional validated platform quota or runtime override",
  },

  // 6. Derived Values (Computed at build / deployment / runtime)
  {
    key: "MCP_RESOURCE_URL",
    kind: "derived",
    source: "git",
    owner: "platform",
    destinations: ["auth_var", "platform_var"],
    description: "Derived OAuth MCP resource URI: PLATFORM_URL + '/mcp'",
  },
  {
    key: "AUTH_ISSUER_URL",
    kind: "derived",
    source: "git",
    owner: "auth",
    destinations: ["platform_var"],
    description:
      "Derived Better Auth issuer endpoint: BETTER_AUTH_URL + '/api/auth'",
  },
  {
    key: "AUTH_JWKS_URL",
    kind: "derived",
    source: "git",
    owner: "auth",
    destinations: ["platform_var"],
    description: "Derived JWKS keyset URL: BETTER_AUTH_URL + '/api/auth/jwks'",
  },
  {
    key: "VIBEEASY_ENVIRONMENT",
    kind: "derived",
    source: "provider",
    owner: "deploy",
    destinations: ["auth_var", "platform_var"],
    description: "Execution environment name (local, development, production)",
  },
  {
    key: "VIBEEASY_RELEASE",
    kind: "derived",
    source: "git_sha",
    owner: "deploy",
    destinations: ["auth_var", "platform_var"],
    description: "Current Git commit SHA or 'local'",
  },
  {
    key: "VIBEEASY_HYPERDRIVE_ID",
    kind: "derived",
    source: "opentofu",
    owner: "deploy",
    destinations: ["wrangler_binding"],
    description:
      "Cloudflare Hyperdrive configuration ID resolved from OpenTofu output",
  },
  {
    key: "BACKUP_BUCKET",
    kind: "derived",
    source: "git",
    owner: "platform",
    destinations: ["wrangler_binding"],
    description: "Dedicated Sandbox backup R2 binding",
  },
  {
    key: "VIBEEASY_DISPATCH_NAMESPACE",
    kind: "derived",
    source: "opentofu",
    owner: "deploy",
    destinations: ["wrangler_binding"],
    description:
      "Workers for Platforms dispatch namespace resolved from OpenTofu output",
  },

  // 7. CI Bootstrap Identity
  {
    key: "DOPPLER_TOKEN",
    kind: "operator_credential",
    source: "ci_bootstrap",
    owner: "ci_bootstrap",
    destinations: ["ci_bootstrap_only"],
    forbiddenDestinations: [
      "auth",
      "platform",
      "cloud_test",
      "infra",
      "dispatch",
    ],
    description:
      "Service token used in CI to authenticate with Doppler CLI; never forwarded to children",
  },
];

export const CONFIG_BY_KEY = new Map(
  CONFIG_CONTRACT.map((item) => [item.key, item]),
);
