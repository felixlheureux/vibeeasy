import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  deploymentBuildContainerConfig,
  deploymentWorkflowConfig,
  getDerivedCoordinates,
  getEnvironmentConfig,
  productionMigrationContainerConfig,
  productionRouteKvId,
  projectSandboxContainerConfig,
  requiredCoordinate,
  resolvePolicyFromEnv,
} from "@vibeeasy/config";

const directory = dirname(fileURLToPath(import.meta.url));
const root = join(directory, "..");
const mode = process.argv[2];
if (mode !== "local" && mode !== "types" && mode !== "deploy")
  throw new Error("Expected local, types or deploy mode");

const configuredId =
  mode === "types" ? undefined : process.env.VIBEEASY_HYPERDRIVE_ID;
const placeholder = "00000000000000000000000000000000";
const id = (configuredId ?? (mode !== "deploy" ? placeholder : "")).replace(
  /-/g,
  "",
);
if (!/^[0-9a-f]{32}$/i.test(id))
  throw new Error(
    "VIBEEASY_HYPERDRIVE_ID must be a 32-hex ID from OpenTofu output",
  );
if (mode === "deploy" && id === placeholder)
  throw new Error("A real Hyperdrive ID is required for deployment");

const targetEnvironment =
  mode !== "deploy"
    ? "local"
    : (process.env.VIBEEASY_ENVIRONMENT ?? "development");
const envConfig = getEnvironmentConfig(targetEnvironment);
const derived = getDerivedCoordinates(envConfig);
const publicationNamespace =
  mode === "types" ? "" : (process.env.VIBEEASY_DISPATCH_NAMESPACE ?? "");
if (
  publicationNamespace &&
  !/^[a-z0-9][a-z0-9-]{1,62}$/.test(publicationNamespace)
)
  throw new Error(
    "VIBEEASY_DISPATCH_NAMESPACE must identify the existing OpenTofu namespace",
  );

const base = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
const policyEnv = mode === "types" ? {} : process.env;
const policy = resolvePolicyFromEnv(policyEnv).quota;
base.workflows = [deploymentWorkflowConfig(envConfig, policy)];
base.containers = [
  projectSandboxContainerConfig(envConfig),
  productionMigrationContainerConfig(envConfig),
  deploymentBuildContainerConfig(envConfig),
];
base.hyperdrive = [{ binding: "HYPERDRIVE", id }];
base.dispatch_namespaces =
  publicationNamespace || mode !== "deploy"
    ? [
        {
          binding: "DISPATCHER",
          namespace: publicationNamespace || "vibeeasy-local",
        },
      ]
    : [];
base.kv_namespaces = [
  {
    binding: "PRODUCTION_ROUTES",
    id: productionRouteKvId(process.env, mode === "deploy"),
  },
];
base.r2_buckets = [
  {
    binding: "DEPLOYMENT_ARTIFACTS",
    bucket_name: `snapshots-${targetEnvironment === "production" ? "prd" : targetEnvironment === "development" ? "dev" : "local"}`,
  },
  {
    binding: "DEVELOPMENT_SOURCE_BACKUPS",
    bucket_name: `snapshots-${targetEnvironment === "production" ? "prd" : targetEnvironment === "development" ? "dev" : "local"}`,
  },
  {
    binding: "DEVELOPMENT_DB_SNAPSHOTS",
    bucket_name: `snapshots-${targetEnvironment === "production" ? "prd" : targetEnvironment === "development" ? "dev" : "local"}`,
  },
];
const release =
  mode !== "deploy"
    ? "local"
    : (process.env.VIBEEASY_RELEASE ??
      execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).trim());
if (mode === "deploy" && !/^[0-9a-f]{40}$/.test(release))
  throw new Error("VIBEEASY_RELEASE must be a full Git commit SHA");

if (mode === "deploy") {
  base.upload_source_maps = true;
  base.secrets.required.push("SENTRY_PLATFORM_DSN");
  base.minify = true;
  base.workers_dev = targetEnvironment !== "development";
  if (targetEnvironment === "development") {
    base.name = "api-dev";
    base.observability = {
      enabled: true,
      redact_query_string: true,
      logs: {
        enabled: true,
        invocation_logs: true,
        head_sampling_rate: 1,
      },
      traces: {
        enabled: true,
        head_sampling_rate: 1,
      },
    };
  }
  base.services = [
    { binding: "AUTH", service: envConfig.authServiceName },
    {
      binding: "WORKSPACE_MAINTENANCE",
      service: base.name,
      entrypoint: "WorkspaceMaintenance",
    },
    {
      binding: "WORKSPACE_OPERATIONS",
      service: base.name,
      entrypoint: "WorkspaceOperations",
    },
  ];
}

base.vars = {
  ...base.vars,
  VIBEEASY_APPS_DOMAIN: envConfig.appsDomain,
  VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS: String(
    policy.deployments.maxConcurrentDeployments,
  ),
  BETTER_AUTH_URL: envConfig.authUrl,
  MCP_RESOURCE_URL: derived.mcpResourceUrl,
  AUTH_ISSUER_URL: derived.authIssuerUrl,
  SANDBOX_SLEEP_AFTER: envConfig.sandboxSleepAfter,
  DASHBOARD_URL: envConfig.dashboardUrl,
  PREVIEW_BASE_HOST: envConfig.previewDomain,
  PREVIEW_HOST_PREFIX: envConfig.previewHostPrefix,
  CLOUDFLARE_ACCOUNT_ID:
    mode !== "deploy"
      ? mode === "types"
        ? ""
        : (process.env.CLOUDFLARE_ACCOUNT_ID ?? "")
      : requiredCoordinate(
          process.env,
          "CLOUDFLARE_ACCOUNT_ID",
          /^[0-9a-f]{32}$/i,
        ),
  VIBEEASY_DISPATCH_NAMESPACE: publicationNamespace,
  VIBEEASY_ENVIRONMENT: targetEnvironment,
  VIBEEASY_RELEASE: release,
};
if (mode === "local") {
  const url = new URL(envConfig.platformUrl);
  base.dev = {
    ip: url.hostname,
    port: Number(url.port),
    local_protocol: "http",
  };
}

const betaQuotaKeys = [
  "VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE",
  "VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER",
  "VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS",
  "VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES",
];
for (const key of betaQuotaKeys) {
  if (mode !== "types" && process.env[key] !== undefined) {
    const val = process.env[key].trim();
    if (!/^\d+$/.test(val) || Number(val) <= 0) {
      throw new Error(
        `Invalid integer for ${key}: "${process.env[key]}". Expected a positive decimal integer.`,
      );
    }
    base.vars[key] = val;
  }
}

writeFileSync(
  join(
    root,
    mode === "deploy" ? "wrangler.generated.jsonc" : `wrangler.${mode}.jsonc`,
  ),
  `${JSON.stringify(base, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(`Generated ${mode} Wrangler config with a Hyperdrive binding`);
