import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  assertSeparateServerSentryProjects,
  buildAuthSecretProjection,
  buildDashboardSentryConfig,
  buildPlatformSecretProjection,
  buildSentryUploadEnv,
  buildWranglerDeployEnv,
  type EnvironmentName,
  ensureDopplerEnvironment,
  getEnvironmentConfig,
  getSanitizedBaseEnv,
} from "@vibeeasy/config";
import { prepareDashboardSourceMaps } from "./dashboard-source-maps.js";
import {
  exactWorkerDeployArgs,
  prepareWorkerSourceMaps,
} from "./worker-source-maps.js";

const [env = "development"] = process.argv.slice(2);
const platformOnly = process.argv.includes("--platform-only");
const serversOnly = process.argv.includes("--servers-only");
const dashboardOnly = process.argv.includes("--dashboard-only");
if (dashboardOnly && (env !== "development" || platformOnly || serversOnly))
  throw new Error(
    "Dashboard-only rollout requires development and no other scope flag",
  );

const validEnvs = ["development", "production"];
if (!validEnvs.includes(env)) {
  console.error(
    `Usage: tsx scripts/deploy-platform.ts [${validEnvs.join("|")}]`,
  );
  process.exit(1);
}

// 1. Ensure Doppler environment wrapping if needed
ensureDopplerEnvironment({
  environment: env as EnvironmentName,
  scriptPath: "scripts/deploy-platform.ts",
  nodeArgs: ["--import", "tsx"],
  args: [
    env,
    ...(platformOnly ? ["--platform-only"] : []),
    ...(serversOnly ? ["--servers-only"] : []),
    ...(dashboardOnly ? ["--dashboard-only"] : []),
  ],
  preferOps: true,
});

// Fail before any secret synchronization/publication when defect ingestion or maps are unconfigured.
const sentryPlatformEnv = dashboardOnly
  ? undefined
  : buildSentryUploadEnv("platform", process.env);
const sentryAuthEnv =
  platformOnly || dashboardOnly
    ? undefined
    : buildSentryUploadEnv("auth", process.env);
if (sentryAuthEnv) assertSeparateServerSentryProjects(process.env);
const release = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();

const deployDashboard = env === "development" && !platformOnly && !serversOnly;
const sentryDashboardEnv = deployDashboard
  ? buildSentryUploadEnv("control_panel", process.env)
  : undefined;
const dashboardSentry = deployDashboard
  ? buildDashboardSentryConfig(
      {
        SENTRY_CONTROL_PANEL_DSN: process.env.SENTRY_CONTROL_PANEL_DSN,
        VIBEEASY_RELEASE: release,
        VIBEEASY_ENVIRONMENT: env,
      },
      true,
    )
  : undefined;

const wranglerDeployEnv = buildWranglerDeployEnv(process.env);

function publishDashboard() {
  if (!sentryDashboardEnv || !dashboardSentry)
    throw new Error("Dashboard deployment was not preflighted");
  console.log("Deploying Control Panel (apps/control-panel)");
  const dashboardBuildEnv = {
    ...wranglerDeployEnv,
    VIBEEASY_ENVIRONMENT: dashboardSentry.environment,
    VIBEEASY_RELEASE: dashboardSentry.release,
    SENTRY_CONTROL_PANEL_DSN: dashboardSentry.dsn,
    VIBEEASY_DASHBOARD_CONFIG: "deploy",
  };
  for (const [command, args] of [
    [
      process.execPath,
      ["--import", "tsx", "scripts/wrangler-config.ts", "deploy"],
    ],
    ["corepack", ["pnpm", "build"]],
  ] as const) {
    const result = spawnSync(command, args, {
      cwd: "apps/control-panel",
      stdio: "inherit",
      env: dashboardBuildEnv,
    });
    if (result.status !== 0)
      throw new Error("Dashboard build failed; no publication attempted");
  }
  prepareDashboardSourceMaps({
    directory: resolve("apps/control-panel/dist/client"),
    release,
    uploadEnv: sentryDashboardEnv,
  });
  const result = spawnSync(
    "corepack",
    [
      "pnpm",
      "exec",
      "wrangler",
      "deploy",
      "--config",
      "dist/dash_dev/wrangler.json",
    ],
    {
      cwd: "apps/control-panel",
      stdio: "inherit",
      env: wranglerDeployEnv,
    },
  );
  if (result.status !== 0)
    throw new Error(
      "Unconfirmed dashboard publication; inspect serving version before retry",
    );
}

if (dashboardOnly) {
  publishDashboard();
  process.exit(0);
}

// 2. Get Hyperdrive ID from OpenTofu output
console.log(`Resolving Hyperdrive ID from ${env} infrastructure...`);
const tofuOut = spawnSync(
  process.execPath,
  ["--import", "tsx", "scripts/infra.ts", "output", env, "hyperdrive_id"],
  { encoding: "utf8" },
);
if (tofuOut.status !== 0) {
  console.error(
    "Failed to fetch Hyperdrive ID from OpenTofu output:",
    tofuOut.stderr,
  );
  process.exit(1);
}

const hyperdriveId = tofuOut.stdout
  .trim()
  .replace(/^"|"$/g, "")
  .replace(/-/g, "");
if (!/^[0-9a-f]{32}$/i.test(hyperdriveId)) {
  console.error(`Invalid Hyperdrive ID resolved: "${hyperdriveId}"`);
  process.exit(1);
}
console.log(`Resolved Hyperdrive ID: ${hyperdriveId}`);

// Resolve Auth's protocol store only when deploying Auth; never project it to Platform.
let oauthKvId: string | undefined;
if (!platformOnly) {
  const oauthKvOut = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/infra.ts", "output", env, "oauth_kv_id"],
    { encoding: "utf8" },
  );
  if (oauthKvOut.status !== 0) {
    console.error(
      "Failed to fetch OAuth KV ID from OpenTofu output:",
      oauthKvOut.stderr,
    );
    process.exit(1);
  }
  oauthKvId = oauthKvOut.stdout.trim().replace(/^"|"$/g, "");
  if (!/^[0-9a-f]{32}$/i.test(oauthKvId)) {
    throw new Error("Invalid OAuth KV ID resolved from OpenTofu output");
  }
}

const baseChildEnv = getSanitizedBaseEnv(process.env);
// Both serving Workers receive exactly the same OpenTofu-owned coordinates.
function infrastructureOutput(name: string): string {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/infra.ts", "output", env, name],
    { encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(`Cannot resolve ${name} from OpenTofu`);
  return result.stdout.trim().replace(/^"|"$/g, "");
}
const publicationNamespace = infrastructureOutput("dispatch_namespace");
if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(publicationNamespace))
  throw new Error(
    "Deployment requires the existing OpenTofu dispatch namespace",
  );
const routeKvId = infrastructureOutput("production_route_kv_id");
if (!/^[0-9a-f]{32}$/i.test(routeKvId) || /^0+$/.test(routeKvId))
  throw new Error("Invalid production routing KV ID from OpenTofu");

// 3. Deploy helper with exact secret projection
function deployWorker({
  name,
  appDir,
  secretsToPush,
}: {
  name: string;
  appDir: string;
  secretsToPush: Record<string, string>;
}) {
  console.log(`\n=== Deploying ${name} (${appDir}) ===`);
  console.log(`Generating deployment Wrangler configuration for ${name}...`);

  const genResult = spawnSync(
    process.execPath,
    ["--import", "tsx", `${appDir}/scripts/wrangler-config.ts`, "deploy"],
    {
      stdio: "inherit",
      env: {
        ...baseChildEnv,
        VIBEEASY_HYPERDRIVE_ID: hyperdriveId,
        ...(appDir === "apps/auth" ? { VIBEEASY_OAUTH_KV_ID: oauthKvId } : {}),
        ...(["apps/platform", "apps/dispatch"].includes(appDir)
          ? {
              VIBEEASY_DISPATCH_NAMESPACE: publicationNamespace,
              VIBEEASY_PRODUCTION_ROUTE_KV_ID: routeKvId,
              VIBEEASY_APPS_DOMAIN: getEnvironmentConfig(env).appsDomain,
            }
          : {}),
        VIBEEASY_ENVIRONMENT: env,
        VIBEEASY_RELEASE: release,
        CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
      },
    },
  );
  if (genResult.status !== 0) {
    console.error(
      `Failed to generate deployment Wrangler configuration for ${name}`,
    );
    process.exit(1);
  }

  const wranglerConfigPath = resolve(`${appDir}/wrangler.generated.jsonc`);

  const uploadEnv =
    appDir === "apps/auth"
      ? sentryAuthEnv
      : appDir === "apps/platform"
        ? sentryPlatformEnv
        : undefined;
  const artifact = uploadEnv
    ? prepareWorkerSourceMaps({
        configPath: wranglerConfigPath,
        release,
        wranglerEnv: wranglerDeployEnv,
        uploadEnv,
      })
    : undefined;

  try {
    if (secretsToPush && Object.keys(secretsToPush).length > 0) {
      console.log(
        `Syncing ${Object.keys(secretsToPush).length} required secrets to ${name}...`,
      );
      const secretResult = spawnSync(
        "corepack",
        [
          "pnpm",
          "exec",
          "wrangler",
          "secret",
          "bulk",
          "--config",
          wranglerConfigPath,
        ],
        {
          input: JSON.stringify(secretsToPush),
          stdio: ["pipe", "inherit", "inherit"],
          env: wranglerDeployEnv,
        },
      );
      if (secretResult.status !== 0) {
        throw new Error(
          `Unconfirmed secret synchronization for ${name}; inspect before retry`,
        );
      }
    }

    console.log(`Deploying ${name} to Cloudflare...`);
    // A lost deploy response may already have published a version. Stop so the
    // operator can inspect that version/configuration before retrying.
    const deployResult = spawnSync(
      "corepack",
      artifact
        ? exactWorkerDeployArgs(wranglerConfigPath, artifact.entrypoint)
        : [
            "pnpm",
            "exec",
            "wrangler",
            "deploy",
            "--config",
            wranglerConfigPath,
          ],
      { stdio: "inherit", env: wranglerDeployEnv },
    );
    if (deployResult.status !== 0) {
      console.error(
        `Inspect the deployed ${name} version/configuration before retrying.`,
      );
      throw new Error(
        `Unconfirmed ${name} deployment; inspect the serving version before retry`,
      );
    }
  } finally {
    artifact?.dispose();
  }
}

// 4. Deploy Auth Worker with auth-only secrets
if (!platformOnly) {
  const authSecrets = buildAuthSecretProjection(process.env);
  deployWorker({
    name: "Auth Worker",
    appDir: "apps/auth",
    secretsToPush: authSecrets,
  });
}

// 5. Deploy Platform Worker with platform-only secrets
const platformSecrets = buildPlatformSecretProjection(process.env);
deployWorker({
  name: "Platform Worker",
  appDir: "apps/platform",
  secretsToPush: platformSecrets,
});

// Production ingress uses the same KV namespace as Platform, including platform-only rollouts.
if (!serversOnly)
  deployWorker({
    name: "Dispatch Worker",
    appDir: "apps/dispatch",
    secretsToPush: {},
  });

// Preview ingress receives only the Working hostname contract.
if (env === "development" && !serversOnly)
  deployWorker({
    name: "Project Ingress Worker",
    appDir: "apps/preview",
    secretsToPush: {},
  });

// 6. Deploy the control panel for a full development rollout.
if (deployDashboard) publishDashboard();

console.log(`\n✅ Platform deployment complete for ${env}!`);
process.exit(0);
