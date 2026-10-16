import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import {
  type DeploymentResource,
  deploymentStepKeys,
  newId,
} from "@vibeeasy/contracts";
import { preview } from "vite";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";

// Actual compiled UI/CSP, synthetic HTTP state. Task 513 owns backend/cloud proof.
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
      "Content-Security-Policy": dashboardAssetContentSecurityPolicy(),
      "Referrer-Policy": "no-referrer",
    },
  },
});
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  browser = await chromium.launch();
  for (const width of [1280, 320])
    for (const dark of [false, true]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: dark ? "dark" : "light",
      });
      try {
        await context.addInitScript(
          (dark) => localStorage.setItem("theme", dark ? "dark" : "light"),
          dark,
        );
        const page = await context.newPage();
        const id = newId("project");
        let history = "not_started";
        let workspace = "cold";
        let failedRead = false;
        let published = false;
        let releaseStatus: "running" | "failed" = "running";
        let account = "a";
        let writes = 0;
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const release = (
          status: DeploymentResource["status"],
          current: boolean,
        ): DeploymentResource => ({
          id: newId("deployment"),
          object: "deployment",
          project_id: id,
          status,
          current,
          desired: !current,
          created_at: "2026-10-14T00:00:00Z",
          started_at: null,
          finished_at: null,
          cancel_requested_at: null,
          error: null,
          steps: deploymentStepKeys.map((key) => ({
            key,
            status: current ? "succeeded" : "pending",
            started_at: null,
            finished_at: null,
            error: null,
          })),
        });
        const current = release("succeeded", true);
        const live = "https://reading-journal.example.invalid";
        await page.route("**/api/**", (route) => {
          const path = new URL(route.request().url()).pathname;
          if (route.request().method() !== "GET") {
            writes++;
            return route.fulfill({ status: 500, json: {} });
          }
          if (path === "/api/identity")
            return route.fulfill({
              json: { authenticated: true, accountScope: account.repeat(64) },
            });
          if (path.endsWith("/workspace"))
            return failedRead
              ? route.fulfill({ status: 503, json: {} })
              : route.fulfill({
                  json: {
                    workspace: { status: workspace },
                    development_process: { status: "not_running" },
                    semantic_process: { status: "not_running" },
                    compute: {
                      status: workspace === "ready" ? "available" : "cold",
                    },
                    source: { status: workspace },
                    command: { status: "idle" },
                    observed_at: 123,
                  },
                });
          if (path.endsWith("/production"))
            return route.fulfill({
              json: {
                object: "production",
                project_id: id,
                production_url: published ? live : null,
                current: published ? current : null,
                desired: published ? release(releaseStatus, false) : null,
                latest: null,
              },
            });
          return route.fulfill({
            json: {
              id,
              object: "project",
              name: "Reading journal 長い 🦊 ".repeat(3),
              slug: "reading-journal",
              database_enabled: false,
              development_state: history,
              created_at: "now",
              updated_at: "now",
              last_activity_at: "now",
            },
          });
        });
        const reflow = async () =>
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
        await page.goto(`${config.dashboardUrl}/projects/${id}`);
        await expect(
          page.getByRole("heading", { name: "Start building with your agent" }),
        ).toBeVisible();
        await expect(page.locator("iframe")).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: /Start preview|Start workspace/ }),
        ).toHaveCount(0);
        await reflow();
        await page.getByRole("button", { name: "Hide agent setup" }).click();
        const refresh = page.getByRole("button", {
          name: "Refresh workspace status",
        });
        await refresh.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByText("Asleep", { exact: true })).toBeVisible();
        history = "started";
        workspace = "ready";
        await page.reload();
        await expect(
          page.getByText("Workspace active", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Continue in your agent" }),
        ).toBeVisible();
        await reflow();
        failedRead = true;
        await refresh.click();
        await expect(
          page.getByText("Workspace state could not be confirmed."),
        ).toBeVisible();
        await expect(
          page.getByText("Workspace active", { exact: true }),
        ).toHaveCount(0);
        await reflow();
        failedRead = false;
        await refresh.click();
        await expect(
          page.getByText("Workspace active", { exact: true }),
        ).toBeVisible();
        await page.getByRole("link", { name: "Review Live" }).click();
        await expect(page.getByText("Not published yet")).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Open live app" }),
        ).toHaveCount(0);
        published = true;
        await page.getByRole("button", { name: "Refresh live app" }).click();
        await expect(
          page.getByRole("link", { name: "Open live app" }),
        ).toHaveAttribute("href", live);
        releaseStatus = "failed";
        await page.getByRole("button", { name: "Refresh live app" }).click();
        await expect(
          page.getByText("The update failed. Your live app is unchanged."),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Open live app" }),
        ).toHaveAttribute("href", live);
        await reflow();
        account = "b";
        published = false;
        await page.reload();
        await expect(page.getByText("Not published yet")).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Open live app" }),
        ).toHaveCount(0);
        await expect(page.locator("iframe")).toHaveCount(0);
        expect(writes).toBe(0);
        expect(errors).toEqual([]);
        console.log(
          `Workspace/Live compiled review passed: ${width}px ${dark ? "dark" : "light"}, zero mutations/iframes`,
        );
      } finally {
        await context.close();
      }
    }
} finally {
  await browser?.close();
  await new Promise<void>((resolve, reject) =>
    server.httpServer.close((error) => (error ? reject(error) : resolve())),
  );
}
