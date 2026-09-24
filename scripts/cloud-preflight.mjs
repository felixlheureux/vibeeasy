import { spawnSync } from "node:child_process";
import { DOPPLER_PROJECT } from "../config/load-node.js";

const args = process.argv.slice(2);

// If not running inside Doppler test config, wrap with doppler run
if (process.env.DOPPLER_CONFIG !== "test") {
  const result = spawnSync(
    "doppler",
    [
      "run",
      "-p",
      DOPPLER_PROJECT,
      "-c",
      "test",
      "--",
      "corepack",
      "pnpm",
      "cloud:preflight:run",
      ...args,
    ],
    { stdio: "inherit" },
  );
  process.exit(result.status ?? 1);
}

const result = spawnSync(
  "corepack",
  ["pnpm", "exec", "tsx", "tests/cloud/preflight.ts", ...args],
  {
    stdio: "inherit",
  },
);
process.exit(result.status ?? 1);
