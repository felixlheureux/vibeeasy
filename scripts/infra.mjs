import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { getEnvironmentConfig } from "../config/environments.js";
import {
  buildTofuChildEnv,
  ensureDopplerEnvironment,
} from "../config/load-node.js";

const [action, env = "development", ...extraArgs] = process.argv.slice(2);

const validActions = ["init", "plan", "apply", "output", "validate", "destroy"];
if (!action || !validActions.includes(action)) {
  console.error(
    `Usage: node scripts/infra.mjs <${validActions.join("|")}> [development|production] [extra tofu args...]`,
  );
  process.exit(1);
}

// 1. Ensure Doppler environment wrapping if needed
ensureDopplerEnvironment({
  environment: env,
  scriptPath: "scripts/infra.mjs",
  args: [action, env, ...extraArgs],
  preferOps: true,
});

// 2. Build strictly allowlisted OpenTofu child environment
const envConfig = getEnvironmentConfig(env);
const tofuEnv = buildTofuChildEnv(process.env, envConfig);

const chdir = resolve(`infra/environments/${env}`);
const tofuArgs = [`-chdir=${chdir}`, action, ...extraArgs];

const result = spawnSync("tofu", tofuArgs, {
  stdio: "inherit",
  env: tofuEnv,
});

process.exit(result.status ?? 1);
