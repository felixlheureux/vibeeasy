import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { validateCloudTestEnv } from "./cloud-test-env.mjs";

try {
  validateCloudTestEnv();
  if (!existsSync(chromium.executablePath())) {
    throw new Error(
      "Playwright Chromium is not installed. Run `corepack pnpm exec playwright install chromium`.",
    );
  }
  console.log("Cloud acceptance configuration is present.");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
