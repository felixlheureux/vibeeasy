import { spawnSync } from "node:child_process";
import { DOPPLER_PROJECT } from "@vibeeasy/config";

const command = [
  "corepack",
  "pnpm",
  "exec",
  "vitest",
  "run",
  "--config",
  "vitest.d1-provider.config.ts",
  ...process.argv.slice(2),
];
// biome-ignore lint/suspicious/noUndeclaredEnvVars: This explicit provider command runs outside Turbo and has no cache.
const dopplerConfig = process.env.DOPPLER_CONFIG;
const [binary, ...args] =
  dopplerConfig === "test"
    ? command
    : ["doppler", "run", "-p", DOPPLER_PROJECT, "-c", "test", "--", ...command];
if (!binary) throw new Error("Missing provider test command");
const result = spawnSync(binary, args, { stdio: "inherit" });
process.exit(result.status ?? 1);
