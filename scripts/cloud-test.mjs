import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);

// If not in Doppler test config and env not loaded, inject via Doppler
if (process.env.DOPPLER_CONFIG !== "test" && !process.env.VIBEEASY_CLOUD_TEST_PLATFORM_URL) {
  const result = spawnSync(
    "doppler",
    ["run", "-p", "platform", "-c", "test", "--", "corepack", "pnpm", "test:cloud:run", ...args],
    { stdio: "inherit" },
  );
  process.exit(result.status ?? 1);
}

const result = spawnSync(
  "corepack",
  ["pnpm", "test:cloud:run", ...args],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
