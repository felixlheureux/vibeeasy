import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import { chromium, expect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { createServer, preview } from "vite";
import referenceConfig from "../design-reference/vite.config.js";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";
import { reviewDashboardShell } from "./dashboard-shell-browser.js";
import {
  reviewCompiledTheme,
  reviewElementTokens,
} from "./design-accessibility-browser.js";
import { reviewGuide } from "./guide-browser.js";
import { reviewProjectAgentSetup } from "./project-agent-setup-browser.js";
import { reviewProjectCreation } from "./project-creation-browser.js";
import { reviewProjectSurfaces } from "./project-surfaces-browser.js";
import { reviewRecovery } from "./recovery-browser.js";
import { reviewSecuritySettings } from "./security-settings-browser.js";

// Explicit presentation proof. Never started by ordinary unit tests.
// Build the dashboard and Auth before running this command.
const panel = fileURLToPath(new URL("../", import.meta.url));
const repository = fileURLToPath(new URL("../../../", import.meta.url));
const marker =
  /Offline design reference|Synthetic table composition|Local sample accepted:|design-reference\/main/;
async function inspectOutput(directory: string): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    expect(entry.name).not.toContain("design-reference");
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) await inspectOutput(path);
    else if (/\.(html|js|css|json|map)$/.test(entry.name)) {
      expect(await readFile(path, "utf8"), path).not.toMatch(marker);
    }
  }
}
await inspectOutput(`${panel}/dist`);
expect(
  await readFile(`${repository}/apps/auth/src/ui-assets.gen.ts`, "utf8"),
).not.toMatch(marker);
expect(await readFile(`${panel}/src/routeTree.gen.ts`, "utf8")).not.toContain(
  "design-reference",
);
await inspectOutput(`${panel}/public`);

const server = await createServer({ ...referenceConfig, configFile: false });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let product: Awaited<ReturnType<typeof preview>> | undefined;
try {
  await server.listen();
  const referenceUrl = server.resolvedUrls?.local[0];
  if (!referenceUrl) throw new Error("Missing owned reference address");
  const origin = new URL(referenceUrl).origin;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const forbiddenRequests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || /^\/(api|v1|auth)(\/|$)/.test(url.pathname)) {
      forbiddenRequests.push(`${url.origin}${url.pathname}`);
      await route.abort();
    } else await route.continue();
  });
  for (const width of [1440, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(origin);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Offline design reference",
    );
    for (const dark of [false, true]) {
      if (dark)
        await page.getByRole("button", { name: "Dark preview" }).click();
      await expect(
        page.getByRole("button", { name: "Dark preview" }),
      ).toHaveAttribute("aria-pressed", String(dark));
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
      const primary = page.getByRole("button", {
        name: "Primary action",
        exact: true,
      });
      await primary.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByText("Local default action selected.", { exact: true }),
      ).toBeVisible();
      await expect(primary).toBeFocused();
      await expect(primary).toHaveCSS("background-image", "none");
      await reviewProjectAgentSetup(page);
      await reviewCompiledTheme(page);
      await reviewElementTokens(primary, "primary", "primary-foreground");
      await primary.hover();
      await reviewElementTokens(primary, "primary-hover", "primary-foreground");
      await page.mouse.move(0, 0);
      await page.getByRole("button", { name: "Submit local sample" }).click();
      await expect(
        page.getByText("Enter a sample label.", { exact: true }),
      ).toBeVisible();
      await page
        .getByLabel("Sample label", { exact: true })
        .fill("Keyboard sample");
      await page.keyboard.press("Enter");
      await expect(
        page.getByText("Local sample accepted: Keyboard sample", {
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Reset form" }).click();
      await expect(
        page.getByLabel("Sample label", { exact: true }),
      ).toHaveValue("");
      const menu = page.getByRole("button", {
        name: "Sample menu",
        exact: true,
      });
      await menu.focus();
      await page.keyboard.press("ArrowDown");
      await expect(
        page.getByRole("menuitem", { name: "Local menu action" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      const sheet = page.getByRole("button", {
        name: "Sample Sheet",
        exact: true,
      });
      await sheet.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("dialog", { name: "Offline Sheet sample" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeFocused();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  }
  expect(forbiddenRequests).toEqual([]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
    })),
  ).toEqual({ local: 0, session: 0, cookie: "" });
  await context.close();

  // Serve actual normal-build SPA files. A fallback 200 must still be product HTML.
  // Exercise the compiled consumer under the actual Worker's asset CSP.
  const assetPolicy = dashboardAssetContentSecurityPolicy(
    getEnvironmentConfig("local").previewDomain,
  );
  product = await preview({
    configFile: false,
    root: panel,
    build: { outDir: "dist/client" },
    preview: {
      host: "127.0.0.1",
      port: 0,
      strictPort: true,
      headers: { "Content-Security-Policy": assetPolicy },
    },
  });
  const productOrigin = product.resolvedUrls?.local[0];
  if (!productOrigin) throw new Error("Missing owned product preview address");
  const productContext = await browser.newContext();
  const productPage = await productContext.newPage();
  for (const path of [
    "design-reference/",
    "design-reference/index.html",
    "design-reference/main.tsx",
  ]) {
    const response = await productPage.goto(new URL(path, productOrigin).href);
    if (!response) throw new Error("Missing product path response");
    expect(await response.text()).not.toMatch(marker);
    await expect(
      productPage.getByRole("heading", { name: "Offline design reference" }),
    ).toHaveCount(0);
  }
  await reviewDashboardShell(productPage, new URL(productOrigin).origin);
  await productContext.close();
  const surfaces = await browser.newContext();
  await reviewProjectSurfaces(
    await surfaces.newPage(),
    new URL(productOrigin).origin,
  );
  await surfaces.close();
  const creation = await browser.newContext();
  await reviewProjectCreation(
    await creation.newPage(),
    new URL(productOrigin).origin,
  );
  await creation.close();
  const security = await browser.newContext();
  await reviewSecuritySettings(
    await security.newPage(),
    new URL(productOrigin).origin,
  );
  await security.close();
  const recovery = await browser.newContext();
  await reviewRecovery(await recovery.newPage(), new URL(productOrigin).origin);
  await recovery.close();
  const guide = await browser.newContext();
  await reviewGuide(await guide.newPage(), new URL(productOrigin).origin);
  await guide.close();
  console.log(
    "Design reference Chromium passed: desktop/mobile/reflow light/dark, local Form, keyboard/portal focus, zero API/external requests or storage, compiled dashboard/Auth exclusion product fallback paths and compiled shell navigation/workspace/Form/account lifetime under actual asset CSP, plus Project collection/settings/deployment/Live/creation and Guide/Account/Security/Appearance presentation, long-email, keyboard and single-submit/reflow proof, plus multiline creation, Edit/catalog-policy preservation and pending/unknown/conflict recovery.",
  );
} finally {
  await browser?.close();
  await server.close();
  await new Promise<void>((resolve, reject) => {
    if (!product) return resolve();
    product.httpServer.close((error) => (error ? reject(error) : resolve()));
    if ("closeAllConnections" in product.httpServer) {
      product.httpServer.closeAllConnections();
    }
  });
}
