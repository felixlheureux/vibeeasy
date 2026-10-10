import { expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import { buildPreviewHost } from "@vibeeasy/contracts";
import { previewEmbeddingResponse } from "../../apps/platform/src/sandbox/preview-embedding.js";

/** Browser security proof with owned HTTP fixtures; cloud acceptance owns actual bootstrap/HMR. */
export async function reviewWorkingAppEmbedding(page: Page, projectId: string) {
  const dashboard = getEnvironmentConfig("local").dashboardUrl;
  const prefix = getEnvironmentConfig("local").previewHostPrefix;
  if (prefix !== "prj-" && prefix !== "project-")
    throw new Error("Invalid preview prefix");
  const host = buildPreviewHost(
    projectId,
    getEnvironmentConfig("local").previewDomain,
    prefix,
  );
  const capability = `https://${host}/s/local-security-fixture`;
  const status = `${dashboard}/api/projects/${projectId}/workspace`;
  const issuance = `${status}/preview-url`;
  let requests = 0;
  const html = previewEmbeddingResponse(
    new Response(
      `<!doctype html><html><body><h1 id="working">Private fixture</h1><form action="/submitted"><button>Submit form</button></form></body></html>`,
      {
        headers: {
          "Content-Type": "text/html",
          "Content-Security-Policy": "script-src 'self'; frame-ancestors *",
          "X-Frame-Options": "DENY",
        },
      },
    ),
    dashboard,
  );
  const headers = Object.fromEntries(html.headers);
  const body = await html.text();
  let readiness = "resting";
  let reads = 0;
  const available = {
    workspace: { status: "ready" },
    development_process: { status: "running" },
    preview: { status: "available", reason: "none" },
  };
  await page.route(status, (route) => {
    reads++;
    return route.fulfill({
      json:
        readiness === "resting"
          ? { workspace: { status: "cold" } }
          : readiness === "starting"
            ? { ...available, development_process: { status: "not_running" } }
            : readiness === "connecting"
              ? {
                  ...available,
                  preview: {
                    status: "unavailable",
                    reason: "preview_route_unavailable",
                  },
                }
              : readiness === "unavailable"
                ? {
                    ...available,
                    preview: {
                      status: "unavailable",
                      reason: "application_unavailable",
                    },
                  }
                : available,
    });
  });
  await page.route(issuance, (route) => {
    requests++;
    return route.fulfill({ json: { preview_url: capability } });
  });
  let failNextFrame = false;
  const context = page.context();
  await context.route(`https://${host}/**`, (route) => {
    if (failNextFrame) {
      failNextFrame = false;
      readiness = "connecting";
      return route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "<!doctype html><p>Initial route unavailable</p>",
      });
    }
    return route.fulfill({ headers, body });
  });
  try {
    await page.reload();
    await expect(page.getByText("Your app is resting")).toBeVisible();
    expect(requests).toBe(0);
    readiness = "starting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Starting your app…")).toBeVisible();
    readiness = "connecting";
    await expect(page.getByText("Connecting to your app…")).toBeVisible({
      timeout: dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
    });
    expect(requests).toBe(0);
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(
        page.getByRole("region", { name: "Working app canvas" }),
      ).toHaveAttribute("aria-busy", "true");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `/tmp/vibeeasy-263-connecting-${width}.png`,
        fullPage: true,
      });
    }
    const convergenceStart = performance.now();
    readiness = "available";
    const frame = page.frameLocator('iframe[title="Working app"]');
    await expect(frame.locator("#working")).toHaveText("Private fixture", {
      timeout: dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
    });
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(requests).toBe(1);
    console.log(
      `Working-app fixture convergence: ${Math.round(performance.now() - convergenceStart)}ms, ${reads} reads, ${requests} capability`,
    );
    readiness = "connecting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(frame.locator("#working")).toHaveText("Private fixture");
    expect(requests).toBe(1);
    // Real Chromium emits load for a 503 frame. A fresh readiness inspection
    // must discard that first navigation and recover on later availability.
    readiness = "resting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Your app is resting")).toBeVisible();
    readiness = "starting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Starting your app…")).toBeVisible();
    failNextFrame = true;
    readiness = "available";
    await expect
      .poll(() => requests, {
        timeout: dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
      })
      .toBe(2);
    await expect(page.getByText("Connecting to your app…")).toBeVisible();
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    readiness = "available";
    await expect(frame.locator("#working")).toHaveText("Private fixture", {
      timeout: dashboardQueryPolicy.workingAppReadinessRefreshMs * 3,
    });
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(requests).toBe(3);

    expect(await page.locator("body").innerText()).not.toContain(
      "local-security-fixture",
    );
    expect(
      await frame.locator("body").evaluate(() => {
        try {
          void window.parent.document;
          return false;
        } catch {
          return true;
        }
      }),
    ).toBe(true);
    expect(
      await frame.locator("body").evaluate(() => {
        try {
          if (!window.top) throw new Error("Missing top");
          window.top.location.href = "https://attacker.invalid/";
          return false;
        } catch {
          return true;
        }
      }),
    ).toBe(true);
    await frame.getByRole("button", { name: "Submit form" }).click();
    await expect
      .poll(() =>
        page
          .frames()
          .some((value) => new URL(value.url()).pathname === "/submitted"),
      )
      .toBe(true);
    const attacker = await context.newPage();
    try {
      await attacker.route("https://attacker.invalid/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<iframe src="https://${host}/"></iframe>`,
        }),
      );
      const violation = attacker.waitForEvent("console", {
        predicate: (message) => message.text().includes("frame-ancestors"),
        timeout: 5_000,
      });
      await attacker.goto("https://attacker.invalid/");
      await violation;
      await expect(
        attacker.frameLocator("iframe").locator("#working"),
      ).toHaveCount(0);
    } finally {
      await attacker.close();
    }
    await expect(
      page.getByRole("link", { name: /full size|fullscreen|expand/i }),
    ).toHaveCount(0);
    const beforeAlias = requests;
    await page.goto(
      `${dashboard}/projects/${projectId}/app?app=live&obsolete=true`,
    );
    await expect(page).toHaveURL(
      `${dashboard}/projects/${projectId}?app=working`,
    );
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(requests).toBe(beforeAlias + 1);
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(1);
    await page.reload();
    await expect(
      page.getByRole("link", { name: "Working · Private" }),
    ).toBeVisible();
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(
        page.frameLocator('iframe[title="Working app"]').locator("#working"),
      ).toHaveText("Private fixture");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const appSurface = page.getByRole("region", {
        name: "Your app",
        exact: true,
      });
      expect(await appSurface.innerText()).not.toMatch(
        /Preview|Development|Production|Checkpoint|HMR|local-security-fixture/,
      );
      await expect(
        page.getByRole("button", { name: /Copy|Share/ }),
      ).toHaveCount(0);
      await page.screenshot({
        path: `/tmp/vibeeasy-372-working-${viewport.width}.png`,
        fullPage: true,
      });
    }

    await expect(page).toHaveURL(
      `${dashboard}/projects/${projectId}?app=working`,
    );
    await page.reload();
    await expect(
      page.getByRole("link", { name: "Working · Private" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.frameLocator('iframe[title="Working app"]').locator("#working"),
    ).toHaveText("Private fixture");
    readiness = "unavailable";
    const issued = requests;
    await page.reload();
    await expect(
      page.getByText("The working app could not be reached."),
    ).toBeVisible();
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    expect(requests).toBe(issued);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 812 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `/tmp/vibeeasy-263-unavailable-${width}.png`,
        fullPage: true,
      });
    }
  } finally {
    await page.unroute(status);
    await page.unroute(issuance);
    await context.unroute(`https://${host}/**`);
    await page.reload();
  }
}
