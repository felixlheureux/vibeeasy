import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect, firefox } from "@playwright/test";
import { newId } from "@vibeeasy/contracts";
import { preview } from "vite";
import { dashboardAssetContentSecurityPolicy } from "../src/asset-policy.js";

// Compiled product/CSP presentation and download lifetime proof. HTTP fixtures
// are deliberate; real session/PostgreSQL/R2 proof belongs to --source-download.
const firefoxEndpoint = process.argv
  .find((arg) => arg.startsWith("--firefox-ws="))
  ?.slice("--firefox-ws=".length);
if (firefoxEndpoint) {
  const endpoint = new URL(firefoxEndpoint);
  if (
    endpoint.protocol !== "ws:" ||
    endpoint.hostname !== "127.0.0.1" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw new Error("Firefox test endpoint must be owned loopback WebSocket");
}
const panel = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "vibeeasy-391-ui-"));
const server = await preview({
  configFile: false,
  root: panel,
  build: { outDir: "dist/client" },
  preview: {
    host: "127.0.0.1",
    port: 0,
    strictPort: true,
    headers: {
      "Content-Security-Policy":
        dashboardAssetContentSecurityPolicy("example.invalid"),
    },
  },
});
const origin = server.resolvedUrls?.local[0];
if (!origin) throw new Error("Missing owned preview origin");
const archive = await readFile(
  join(panel, "test/fixtures/source-download/checkpoint.tar.zst"),
);
const sha = createHash("sha256").update(archive).digest("hex");
try {
  for (const browserType of [chromium, firefox]) {
    const browser =
      browserType === firefox && firefoxEndpoint
        ? await firefox.connect(firefoxEndpoint, {
            exposeNetwork: "<loopback>",
          })
        : await browserType.launch();
    try {
      for (const dark of [false, true]) {
        const context = await browser.newContext({
          viewport: { width: 1440, height: 900 },
          acceptDownloads: true,
          hasTouch: browserType === chromium,
        });
        const delayed: { release?: (() => void) | undefined } = {};
        const settle = () => {
          delayed.release?.();
          delayed.release = undefined;
        };
        try {
          await context.addInitScript(
            (theme) => {
              localStorage.setItem("vibeeasy-appearance", theme);
            },
            dark ? "dark" : "light",
          );
          const page = await context.newPage();
          const projectId = newId("project");
          let identityScope = "a".repeat(64);
          let downloads = 0;
          page.on("download", () => {
            downloads++;
          });
          let available: boolean | undefined = true;
          let mode: "ok" | "integrity" | "oversize" | "denied" | "delayed" =
            "ok";
          let archiveReads = 0;
          const project = {
            id: projectId,
            object: "project",
            name: "Long synthetic Project identity ".repeat(3),
            slug: "synthetic-source",
            database_enabled: false,
            development_state: "not_started",
            created_at: "2026-10-11T00:00:00Z",
            updated_at: "2026-10-11T00:00:00Z",
            last_activity_at: "2026-10-11T00:00:00Z",
            archived_at: "2026-10-11T00:00:00Z",
          };
          await page.route("**/api/**", async (route) => {
            const path = new URL(route.request().url()).pathname;
            if (path === "/api/identity")
              return route.fulfill({
                json: { authenticated: true, accountScope: identityScope },
              });
            if (
              path === `/api/projects/${projectId}` &&
              identityScope === "b".repeat(64)
            )
              return route.fulfill({ status: 403 });
            if (path === `/api/projects/${projectId}`)
              return route.fulfill({
                json: { ...project, checkpoint_available: available },
              });
            if (path.endsWith("/source-archive")) {
              archiveReads++;
              if (mode === "delayed")
                await new Promise<void>((resolve) => {
                  delayed.release = resolve;
                });
              if (mode === "denied") return route.fulfill({ status: 403 });
              return route.fulfill({
                body: archive,
                headers: {
                  "Content-Type": "application/octet-stream",
                  "X-VibeEasy-Source-Size":
                    mode === "oversize" ? "17000000" : String(archive.length),
                  "X-VibeEasy-Source-SHA256":
                    mode === "integrity" ? "0".repeat(64) : sha,
                  "X-VibeEasy-Source-Commit": "b".repeat(40),
                  "Cache-Control": "private, no-store",
                },
              });
            }
            throw new Error(`Unexpected fixture request: ${path}`);
          });
          await page.goto(`${origin}projects/${projectId}/settings`);
          await expect(
            page.getByRole("button", { name: "Download source code" }),
          ).toHaveCount(0);
          await page.getByRole("link", { name: "Code", exact: true }).click();
          await expect(page).toHaveURL(`${origin}projects/${projectId}/code`);
          await expect(
            page.getByRole("link", { name: "Code", exact: true }),
          ).toHaveAttribute("aria-current", "page");
          await expect(
            page.getByRole("heading", { name: "Source code", exact: true }),
          ).toBeVisible();
          expect(archiveReads).toBe(0);
          for (const width of [1440, 375, 320]) {
            await page.setViewportSize({ width, height: 900 });
            const settings = await page
              .getByRole("link", { name: "Settings", exact: true })
              .boundingBox();
            const code = await page
              .getByRole("link", { name: "Code", exact: true })
              .boundingBox();
            expect(settings).not.toBeNull();
            expect(code).not.toBeNull();
            expect(code?.y).toBe(settings?.y);
            const button = page.getByRole("button", {
              name: "Download source code",
            });
            await expect(button).toBeEnabled();
            expect(
              await button.evaluate((el) => el.getBoundingClientRect().height),
            ).toBeGreaterThanOrEqual(44);
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true);
            const event = page.waitForEvent("download");
            if (browserType === chromium && width === 375) await button.tap();
            else {
              await button.focus();
              await page.keyboard.press("Enter");
            }
            const download = await event;
            expect(await download.failure()).toBeNull();
            expect(download.suggestedFilename()).toMatch(/-bbbbbbbbbbbb\.zip$/);
            const zip = join(
              directory,
              `${browserType.name()}-${dark}-${width}.zip`,
            );
            await download.saveAs(zip);
            execFileSync("python3", [
              "-c",
              'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.read("nested/source.txt")==b"source\\n"\nassert not any(".git" in p.split("/") for p in z.namelist())',
              zip,
            ]);
            await expect(page.getByText(/Source ZIP prepared/)).toBeVisible();
          }
          for (const value of [false, undefined]) {
            available = value;
            await page.getByRole("button", { name: "Refresh Project" }).click();
            await expect(
              page.getByRole("button", { name: "Download source code" }),
            ).toBeDisabled();
            await expect(
              page.getByText(
                value === false
                  ? "Save a checkpoint before downloading."
                  : /Checkpoint availability is unknown/,
              ),
            ).toBeVisible();
          }
          available = true;
          await page.getByRole("button", { name: "Refresh Project" }).click();
          await expect(
            page.getByRole("button", { name: "Download source code" }),
          ).toBeEnabled();
          for (const outcome of ["integrity", "oversize", "denied"] as const) {
            mode = outcome;
            await page
              .getByRole("button", { name: "Download source code" })
              .click();
            await expect(page.getByRole("alert")).toBeVisible();
          }
          mode = "delayed";
          await page
            .getByRole("button", { name: "Download source code" })
            .click();
          await expect.poll(() => delayed.release !== undefined).toBe(true);
          const reads = archiveReads;
          await expect(
            page.getByRole("button", { name: "Preparing source ZIP…" }),
          ).toBeDisabled();
          await page.getByRole("button", { name: "Cancel download" }).click();
          await expect(
            page.getByText("Source download cancelled."),
          ).toBeVisible();
          settle();
          expect(archiveReads).toBe(reads);
          mode = "delayed";
          await page
            .getByRole("button", { name: "Download source code" })
            .click();
          await expect.poll(() => delayed.release !== undefined).toBe(true);
          await page
            .getByRole("link", { name: "Settings", exact: true })
            .click();
          settle();
          await expect(
            page.getByRole("heading", { name: "Database", exact: true }),
          ).toBeVisible();
          await expect(page.getByText(/Source ZIP prepared/)).toHaveCount(0);
          expect(downloads).toBe(3);
          await page.goto(`${origin}projects/${projectId}/code`);
          await page
            .getByRole("button", { name: "Download source code" })
            .click();
          await expect.poll(() => delayed.release !== undefined).toBe(true);
          identityScope = "b".repeat(64);
          await page.evaluate(() => {
            const channel = new BroadcastChannel("vibeeasy-dashboard-auth");
            channel.postMessage("changed");
            channel.close();
          });
          await expect(
            page.getByText(
              "This Project is unavailable or you do not have access.",
              { exact: true },
            ),
          ).toBeVisible();
          settle();
          await expect(
            page.getByRole("button", { name: "Download source code" }),
          ).toHaveCount(0);
          await expect(page.getByText(/Source ZIP prepared/)).toHaveCount(0);
          expect(downloads).toBe(3);
          console.info(
            `${browserType.name()} compiled source-download UI passed: ${dark ? "dark" : "light"}, desktop/375/320px, archived/absence/unknown, verified ZIP extraction, integrity/size/auth, cancel/route/account teardown under product CSP.`,
          );
        } finally {
          settle();
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise<void>((resolve, reject) =>
    server.httpServer.close((error) => (error ? reject(error) : resolve())),
  );
  await rm(directory, { recursive: true, force: true });
}
