import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  buildAuthSecretProjection,
  buildPlatformSecretProjection,
  buildWranglerDeployEnv,
  type EnvironmentName,
  ensureDopplerEnvironment,
  getEnvironmentConfig,
  getSanitizedBaseEnv,
} from "@vibeeasy/config";

const [env = "development"] = process.argv.slice(2);
const platformOnly = process.argv.includes("--platform-only");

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
  args: platformOnly ? [env, "--platform-only"] : [env],
  preferOps: true,
});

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

const wranglerDeployEnv = buildWranglerDeployEnv(process.env);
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
        ...(appDir !== "apps/auth"
          ? {
              VIBEEASY_DISPATCH_NAMESPACE: publicationNamespace,
              VIBEEASY_PRODUCTION_ROUTE_KV_ID: routeKvId,
              VIBEEASY_APPS_DOMAIN: getEnvironmentConfig(env).appsDomain,
            }
          : {}),
        VIBEEASY_ENVIRONMENT: env,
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
      console.error(`Failed to sync secrets for ${name}`);
      process.exit(1);
    }
  }

  console.log(`Deploying ${name} to Cloudflare...`);
  // A lost deploy response may already have published a version. Stop so the
  // operator can inspect that version/configuration before retrying.
  const deployResult = spawnSync(
    "corepack",
    ["pnpm", "exec", "wrangler", "deploy", "--config", wranglerConfigPath],
    { stdio: "inherit", env: wranglerDeployEnv },
  );
  if (deployResult.status !== 0) {
    console.error(
      `Inspect the deployed ${name} version/configuration before retrying.`,
    );
    process.exit(deployResult.status ?? 1);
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
deployWorker({
  name: "Dispatch Worker",
  appDir: "apps/dispatch",
  secretsToPush: {},
});

// 6. Deploy preview ingress Worker in development
if (env === "development" && !platformOnly) {
  console.log("\n=== Deploying Preview Ingress Worker (apps/preview) ===");
  const previewResult = spawnSync(
    "corepack",
    [
      "pnpm",
      "exec",
      "wrangler",
      "deploy",
      "--config",
      "apps/preview/wrangler.jsonc",
    ],
    {
      stdio: "inherit",
      env: wranglerDeployEnv,
    },
  );
  if (previewResult.status !== 0) {
    console.error("Failed to deploy preview ingress Worker");
    process.exit(previewResult.status ?? 1);
  }

  console.log("\n=== Deploying Control Panel (apps/control-panel) ===");
  for (const [command, args] of [
    [
      process.execPath,
      ["--import", "tsx", "scripts/wrangler-config.ts", "deploy"],
    ],
    ["corepack", ["pnpm", "build"]],
    [
      "corepack",
      [
        "pnpm",
        "exec",
        "wrangler",
        "deploy",
        "--config",
        "dist/dash_dev/wrangler.json",
      ],
    ],
  ] as const) {
    const result = spawnSync(command, args, {
      cwd: "apps/control-panel",
      stdio: "inherit",
      env: {
        ...wranglerDeployEnv,
        VIBEEASY_ENVIRONMENT: "development",
        VIBEEASY_DASHBOARD_CONFIG: "deploy",
      },
    });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}

console.log(`\n✅ Platform deployment complete for ${env}!`);
process.exit(0);
