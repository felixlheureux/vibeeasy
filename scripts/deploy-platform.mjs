import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const [env = "development"] = process.argv.slice(2);

const validEnvs = ["development", "production"];
if (!validEnvs.includes(env)) {
  console.error(`Usage: node scripts/deploy-platform.mjs [${validEnvs.join("|")}]`);
  process.exit(1);
}

const configMap = {
  development: "dev_ops",
  production: "prd_ops",
};

const dopplerConfig = configMap[env];

// If not running inside the expected Doppler config, wrap with doppler run
if (process.env.DOPPLER_CONFIG !== dopplerConfig) {
  const result = spawnSync(
    "doppler",
    ["run", "--project", "platform", "--config", dopplerConfig, "--", process.execPath, "scripts/deploy-platform.mjs", env],
    { stdio: "inherit" },
  );
  process.exit(result.status ?? 1);
}

// 1. Get Hyperdrive ID from OpenTofu output
console.log(`Resolving Hyperdrive ID from ${env} infrastructure...`);
const tofuOut = spawnSync(
  process.execPath,
  ["scripts/infra.mjs", "output", env, "hyperdrive_id"],
  { encoding: "utf8" },
);
if (tofuOut.status !== 0) {
  console.error("Failed to fetch Hyperdrive ID from OpenTofu output:", tofuOut.stderr);
  process.exit(1);
}

const hyperdriveId = tofuOut.stdout.trim().replace(/^"|"$/g, "").replace(/-/g, "");
if (!/^[0-9a-f]{32}$/i.test(hyperdriveId)) {
  console.error(`Invalid Hyperdrive ID resolved: "${hyperdriveId}"`);
  process.exit(1);
}
console.log(`Resolved Hyperdrive ID: ${hyperdriveId}`);

// 2. Deploy helper
function deployWorker({ name, appDir, maxAttempts = 1 }) {
  console.log(`\n=== Deploying ${name} (${appDir}) ===`);
  console.log(`Generating deployment Wrangler configuration for ${name}...`);
  const genResult = spawnSync(
    process.execPath,
    [`${appDir}/scripts/wrangler-config.mjs`, "deploy"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        VIBEEASY_HYPERDRIVE_ID: hyperdriveId,
        VIBEEASY_ENVIRONMENT: env,
      },
    },
  );
  if (genResult.status !== 0) {
    console.error(`Failed to generate deployment Wrangler configuration for ${name}`);
    process.exit(1);
  }

  const wranglerConfigPath = resolve(`${appDir}/wrangler.generated.jsonc`);
  const wranglerConfig = JSON.parse(readFileSync(wranglerConfigPath, "utf8"));
  const requiredSecrets = wranglerConfig.secrets?.required ?? [];

  const secretsToPush = {};
  const missingSecrets = [];
  for (const secretKey of requiredSecrets) {
    const val = process.env[secretKey];
    if (!val) {
      missingSecrets.push(secretKey);
    } else {
      secretsToPush[secretKey] = val;
    }
  }

  if (missingSecrets.length > 0) {
    console.error(
      `Cannot deploy ${name}: missing required secrets in Doppler: ${missingSecrets.join(", ")}`,
    );
    process.exit(1);
  }

  if (Object.keys(secretsToPush).length > 0) {
    console.log(`Syncing ${Object.keys(secretsToPush).length} required secrets to ${name}...`);
    const secretResult = spawnSync(
      "corepack",
      ["pnpm", "exec", "wrangler", "secret", "bulk", "--config", wranglerConfigPath],
      {
        input: JSON.stringify(secretsToPush),
        stdio: ["pipe", "inherit", "inherit"],
      },
    );
    if (secretResult.status !== 0) {
      console.error(`Failed to sync secrets for ${name}`);
      process.exit(1);
    }
  }

  console.log(`Deploying ${name} to Cloudflare...`);
  let deployResult;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1) {
      console.log(`\nRetrying deploy of ${name} (attempt ${attempt}/${maxAttempts})...`);
    }
    deployResult = spawnSync(
      "corepack",
      ["pnpm", "exec", "wrangler", "deploy", "--config", wranglerConfigPath],
      {
        stdio: "inherit",
        env: process.env,
      },
    );
    if (deployResult.status === 0) break;
    if (attempt < maxAttempts) {
      console.log("Deploy attempt failed, waiting 5 seconds before retrying...");
      spawnSync("sleep", ["5"]);
    }
  }
  if (deployResult.status !== 0) {
    process.exit(deployResult.status ?? 1);
  }
}

// 3. Deploy Auth Worker
deployWorker({ name: "Auth Worker", appDir: "apps/auth", maxAttempts: 1 });

// 4. Deploy Platform Worker (with retries for large container image pushes)
deployWorker({ name: "Platform Worker", appDir: "apps/platform", maxAttempts: 3 });

// 5. Deploy preview ingress Worker in development
if (env === "development") {
  console.log("\n=== Deploying Preview Ingress Worker (apps/preview) ===");
  const previewResult = spawnSync(
    "corepack",
    ["pnpm", "exec", "wrangler", "deploy", "--config", "apps/preview/wrangler.jsonc"],
    {
      stdio: "inherit",
      env: process.env,
    },
  );
  if (previewResult.status !== 0) {
    console.error("Failed to deploy preview ingress Worker");
    process.exit(previewResult.status ?? 1);
  }
}

console.log(`\n✅ Platform deployment complete for ${env}!`);
process.exit(0);
