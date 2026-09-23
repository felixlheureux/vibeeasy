import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const [action, env = "development", ...extraArgs] = process.argv.slice(2);

const validActions = ["init", "plan", "apply", "output", "validate", "destroy"];
if (!action || !validActions.includes(action)) {
  console.error(`Usage: node scripts/infra.mjs <${validActions.join("|")}> [development|production|staging] [extra tofu args...]`);
  process.exit(1);
}

const configMap = {
  development: "dev_ops",
  production: "prd_ops",
};

const dopplerConfig = configMap[env];
const chdir = resolve(`infra/environments/${env}`);

// If not running inside the expected Doppler config, wrap with doppler run
if (dopplerConfig && process.env.DOPPLER_CONFIG !== dopplerConfig) {
  const result = spawnSync(
    "doppler",
    ["run", "--project", "platform", "--config", dopplerConfig, "--", process.execPath, "scripts/infra.mjs", action, env, ...extraArgs],
    { stdio: "inherit" },
  );
  process.exit(result.status ?? 1);
}

// Injected Doppler environment -> map canonical names to OpenTofu TF_VAR_*
const tofuEnv = {
  ...process.env,
  ...(process.env.CLOUDFLARE_ACCOUNT_ID
    ? { TF_VAR_cloudflare_account_id: process.env.CLOUDFLARE_ACCOUNT_ID }
    : {}),
  ...(process.env.NEON_REGION_ID
    ? { TF_VAR_neon_region_id: process.env.NEON_REGION_ID }
    : {}),
};

const tofuArgs = [`-chdir=${chdir}`, action, ...extraArgs];

const result = spawnSync("tofu", tofuArgs, {
  stdio: "inherit",
  env: tofuEnv,
});

process.exit(result.status ?? 1);
