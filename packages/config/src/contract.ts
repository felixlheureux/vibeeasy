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
  | "dashboard"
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
  | "dashboard_public_build"
  | "dashboard_var"
  | "dispatch_var"
  | "preview_var"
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
  readonly optional?: boolean;
}

export const CONFIG_CONTRACT: readonly ConfigKeyDefinition[] = [
  {
    key: "SENTRY_CONTROL_PANEL_DSN",
    kind: "public_config",
    source: "doppler",
    owner: "dashboard",
    destinations: ["dashboard_public_build"],
    optional: true,
    description:
      "Intentionally public browser ingestion DSN; required for dashboard deployment",
  },
  ...(["auth", "platform"] as const).map((service) => ({
    key: `SENTRY_${service.toUpperCase()}_DSN`,
    kind: "secret" as const,
    source: "doppler" as const,
    owner: service,
    destinations: [`${service}_secret` as const],
    description: `${service} defect ingestion DSN; required for explicit deployments, optional locally`,
    optional: true,
  })),
  {
    key: "SENTRY_AUTH_TOKEN",
    kind: "operator_credential",
    source: "doppler",
    owner: "deploy",
    destinations: ["tooling_env"],
    forbiddenDestinations: [
      "auth",
      "platform",
      "dashboard",
      "dispatch",
      "browser",
    ],
    description: "Sentry source-map upload credential, tooling only",
  },
  {
    key: "SENTRY_VERIFICATION_TOKEN",
    kind: "operator_credential",
    source: "doppler",
    owner: "deploy",
    destinations: ["tooling_env"],
    forbiddenDestinations: [
      "auth",
      "platform",
      "dashboard",
      "dispatch",
      "browser",
    ],
    optional: true,
    description:
      "Read-only Sentry event inspection for hosted verification, never deployed",
  },
  ...(
    [
      "SENTRY_ORG",
      "SENTRY_AUTH_PROJECT",
      "SENTRY_PLATFORM_PROJECT",
      "SENTRY_CONTROL_PANEL_PROJECT",
    ] as const
  ).map((key) => ({
    key,
    kind: "public_config" as const,
    source: "doppler" as const,
    owner: "deploy" as const,
    destinations: ["tooling_env" as const],
    description:
      "Sentry source-map deployment coordinate, never a runtime binding",
  })),
  // 1. Secrets (Doppler)
  {
    key: "BETTER_AUTH_SECRET",
    kind: "secret",
    source: "doppler",
    owner: "auth",
    destinations: ["auth_secret"],
    forbiddenDestinations: ["platform", "cloud_test", "infra", "dispatch"],
    description: "Human-session signing secret for Better Auth identity Worker",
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

  // 2. Operator Credentials (Doppler)
  {
    key: "VIBEEASY_APP_AUTH_ROOT_SECRET",
    optional: true,
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: [
      "auth",
      "dashboard",
      "browser",
      "mcp",
      "dispatch",
      "cloud_test",
      "infra",
    ],
    description:
      "High-entropy Platform-only root for generated App session secrets and domain-separated account signing; required when App auth is supported",
  },
  {
    key: "PRODUCTION_WFP_API_TOKEN",
    optional: true,
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "dispatch", "cloud_test", "infra"],
    description:
      "Account-scoped Workers Scripts Write credential for deployment-only immutable candidate publication",
  },
  {
    key: "PRODUCTION_D1_API_TOKEN",
    optional: true,
    kind: "secret",
    source: "doppler",
    owner: "platform",
    destinations: ["platform_secret"],
    forbiddenDestinations: ["auth", "dispatch", "cloud_test", "infra"],
    description:
      "Account-scoped D1 Write credential for deployment-only production database provisioning",
  },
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
      "Cloudflare API token for cloud acceptance Container inspection, temporary cleanup-Worker deploy/delete and disposable D1 contract fixtures",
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
    destinations: ["platform_var", "dashboard_var", "cloud_test_config"],
    description: "Canonical public origin for the Platform Worker",
  },
  {
    key: "DASHBOARD_URL",
    kind: "public_config",
    source: "git",
    owner: "dashboard",
    destinations: ["dashboard_var", "platform_var"],
    description: "Canonical single human control-panel origin",
  },
  {
    key: "PREVIEW_BASE_HOST",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "preview_var", "dashboard_var"],
    description:
      "Canonical Project preview domain, independent of Sandbox provider URLs",
  },
  {
    key: "PREVIEW_HOST_PREFIX",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var", "preview_var"],
    description: "Canonical environment-specific Project preview host prefix",
  },
  {
    key: "SANDBOX_SLEEP_AFTER",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description:
      "Provider inactivity fallback after normal checkpoint-covered retirement",
  },
  {
    key: "CLOUDFLARE_ACCOUNT_ID",
    kind: "public_config",
    source: "doppler",
    owner: "infra",
    destinations: ["tofu_env", "cloud_test_config", "platform_var"],
    description: "Cloudflare account ID coordinate",
  },
  {
    key: "CLOUDFLARE_ZONE_ID",
    kind: "public_config",
    source: "doppler",
    owner: "infra",
    destinations: ["tofu_env"],
    forbiddenDestinations: ["auth", "platform", "dispatch", "cloud_test"],
    description:
      "Cloudflare Zone ID for the environment domain (e.g., vibeeasy.dev zone)",
  },
  {
    key: "NEON_REGION_ID",
    kind: "public_config",
    source: "doppler",
    owner: "infra",
    destinations: ["tofu_env"],
    description: "Neon cloud region identifier",
  },
  {
    key: "VIBEEASY_APPS_DOMAIN",
    kind: "public_config",
    source: "git",
    owner: "deploy",
    destinations: ["dispatch_var", "platform_var", "tofu_env"],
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
    key: "VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS",
    kind: "public_config",
    source: "git",
    owner: "platform",
    destinations: ["platform_var"],
    description:
      "Validated deployment Workflow concurrency, default one, maximum 100",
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
    description: "Canonical Cloudflare OAuth issuer: BETTER_AUTH_URL",
  },
  {
    key: "VIBEEASY_ENVIRONMENT",
    kind: "derived",
    source: "provider",
    owner: "deploy",
    destinations: ["auth_var", "platform_var", "dashboard_public_build"],
    description: "Execution environment name (local, development, production)",
  },
  {
    key: "VIBEEASY_RELEASE",
    kind: "derived",
    source: "git_sha",
    owner: "deploy",
    destinations: ["auth_var", "platform_var", "dashboard_public_build"],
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
    key: "VIBEEASY_OAUTH_KV_ID",
    kind: "derived",
    source: "opentofu",
    owner: "auth",
    destinations: ["wrangler_binding"],
    forbiddenDestinations: ["platform", "dispatch", "cloud_test"],
    description:
      "Auth-only OAuth KV namespace ID resolved from OpenTofu output",
  },
  {
    key: "VIBEEASY_PRODUCTION_ROUTE_KV_ID",
    kind: "derived",
    source: "opentofu",
    owner: "deploy",
    destinations: ["wrangler_binding"],
    description:
      "Shared production routing KV namespace ID resolved from OpenTofu output",
  },
  {
    key: "VIBEEASY_DISPATCH_NAMESPACE",
    optional: true,
    kind: "derived",
    source: "opentofu",
    owner: "deploy",
    destinations: ["wrangler_binding", "platform_var"],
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
