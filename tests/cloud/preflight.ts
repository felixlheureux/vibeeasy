import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { cloudTestConfig } from "./config.js";

try {
  cloudTestConfig();
  if (!existsSync(chromium.executablePath())) {
    throw new Error(
      "CONFIGURATION: Playwright Chromium is not installed. Run `corepack pnpm exec playwright install chromium`.",
    );
  }
  process.stdout.write("Cloud acceptance preflight passed.\n");
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
