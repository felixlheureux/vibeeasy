import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { newId } from "@vibeeasy/contracts";
import { preview } from "vite";
import { reviewWorkingAppEmbedding } from "../../../tests/local/working-app-embedding.js";
import { reviewWorkingAppHmr } from "../../../tests/local/working-app-hmr.js";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";

// Compiled UI/CSP fixtures; real human authorization and hosted startup belong to Task 434.
const config = getEnvironmentConfig("local");
const profile = dashboardDevelopmentProfile("local");
const server = await preview({
  configFile: false,
  root: fileURLToPath(new URL("../", import.meta.url)),
  build: { outDir: "dist/client" },
  preview: {
    host: profile.host,
    port: profile.port,
    strictPort: true,
    headers: {
      "Content-Security-Policy": dashboardAssetContentSecurityPolicy(
        config.previewDomain,
      ),
      "Referrer-Policy": "no-referrer",
    },
  },
});
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  browser = await chromium.launch();
  const id = newId("project");
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.route("**/api/identity", (r) =>
      r.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      }),
    );
    await page.route(`**/api/projects/${id}`, (r) =>
      r.fulfill({
        json: {
          id,
          object: "project",
          name: "Preview review",
          slug: "preview-review",
          database_enabled: false,
          development_state: "started",
          created_at: "now",
          updated_at: "now",
          last_activity_at: "now",
        },
      }),
    );
    await page.route(`**/api/projects/${id}/production`, (r) =>
      r.fulfill({
        json: {
          object: "production",
          project_id: id,
          production_url: null,
          current: null,
          desired: null,
          latest: null,
        },
      }),
    );
    await page.route(`**/api/projects/${id}/source-download`, (r) =>
      r.fulfill({ status: 404, json: {} }),
    );
    await page.route(`**/api/projects/${id}/workspace`, (r) =>
      r.fulfill({ json: { workspace: { status: "cold" } } }),
    );
    await page.goto(`${config.dashboardUrl}/projects/${id}`);
    await reviewWorkingAppEmbedding(page, id);
    if (process.argv.includes("--hmr")) await reviewWorkingAppHmr(page, id);
  } finally {
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise<void>((resolve, reject) =>
    server.httpServer.close((e) => (e ? reject(e) : resolve())),
  );
}
