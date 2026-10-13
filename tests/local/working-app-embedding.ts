import { expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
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
  const issuance = `${status}/preview-start`;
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
  const available = {
    workspace: { status: "ready" },
    preview_start: { status: "available", reason: "none" },
    development_process: { status: "running" },
    preview: { status: "available", reason: "none" },
  };
  await page.route(status, (route) => {
    return route.fulfill({
      json:
        readiness === "resting"
          ? { workspace: { status: "cold" } }
          : readiness === "starting"
            ? {
                ...available,
                preview_start: {
                  status: "unknown",
                  reason: "observation_failed",
                },
                development_process: { status: "not_running" },
              }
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
                    preview_start: {
                      status: "unavailable",
                      reason: "workspace_not_ready",
                    },
                    preview: {
                      status: "unavailable",
                      reason: "application_unavailable",
                    },
                  }
                : readiness === "eligible"
                  ? {
                      ...available,
                      development_process: { status: "not_running" },
                      preview: {
                        status: "unavailable",
                        reason: "development_process_not_running",
                      },
                    }
                  : available,
    });
  });
  let settleStartup = () => {};
  let startupGate: Promise<void> | undefined;
  await page.route(issuance, async (route) => {
    requests++;
    readiness = "available";
    if (startupGate) await startupGate;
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
    readiness = "eligible";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Available", { exact: true })).toBeVisible();
    await expect(page.getByText("Available", { exact: true })).toHaveAttribute(
      "data-tone",
      "success",
    );
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    expect(requests).toBe(0);
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    const start = page.getByRole("button", {
      name: "Start preview",
      exact: true,
    });
    for (const dark of [false, true]) {
      const original = page.url();
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page
        .getByRole("menuitem", { name: "Appearance", exact: true })
        .click();
      const choice = page.getByRole("radio", {
        name: dark ? "Dark" : "Light",
        exact: true,
      });
      await choice.check();
      await expect(choice).toBeChecked();
      await page.goBack();
      await expect(page).toHaveURL(original);
      await expect(start).toBeEnabled();
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 812 });
        await expect(start).toBeEnabled();
        await start.focus();
        await expect(start).toBeFocused();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: `/tmp/vibeeasy-440-available-${dark ? "dark" : "light"}-${width}.png`,
          fullPage: true,
        });
      }
    }
    expect(requests).toBe(0);
    startupGate = new Promise<void>((resolve) => {
      settleStartup = resolve;
    });
    await start.focus();
    await page.keyboard.press("Enter");
    const pendingStart = page.getByRole("button", {
      name: "Starting preview…",
      exact: true,
    });
    await expect(pendingStart).toBeDisabled();
    await expect(page.getByText("Starting your preview…")).toBeVisible();
    await pendingStart.dispatchEvent("click");
    expect(requests).toBe(1);
    await page.screenshot({
      path: "/tmp/vibeeasy-440-pending-dark-375.png",
      fullPage: true,
    });
    settleStartup();
    startupGate = undefined;
    const frame = page.frameLocator('iframe[title="Working app"]');
    await expect(frame.locator("#working")).toHaveText("Private fixture");
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(requests).toBe(1);
    const handle = await page
      .locator('iframe[title="Working app"]')
      .elementHandle();
    readiness = "connecting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(frame.locator("#working")).toHaveText("Private fixture");
    expect(await handle?.evaluate((node) => node.isConnected)).toBe(true);
    expect(requests).toBe(1);
    // Chromium emits load for 503: authoritative inspection must reject it.
    readiness = "resting";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Your app is resting")).toBeVisible();
    readiness = "eligible";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    failNextFrame = true;
    await start.click();
    await expect(
      page.getByText("The working app could not be reached."),
    ).toBeVisible();
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    expect(requests).toBe(2);
    await page.screenshot({
      path: "/tmp/vibeeasy-440-error-dark-375.png",
      fullPage: true,
    });
    readiness = "available";
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(start).toBeEnabled();
    expect(requests).toBe(2);
    await start.click();
    await expect(frame.locator("#working")).toHaveText("Private fixture");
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
    await expect(start).toBeEnabled();
    expect(requests).toBe(beforeAlias);
    await start.click();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    expect(requests).toBe(beforeAlias + 1);
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(1);
    await page.reload();
    await expect(
      page.getByRole("link", { name: "Working · Private" }),
    ).toBeVisible();
    await start.click();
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
        /Development|Production|Checkpoint|HMR|local-security-fixture/,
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
    await start.click();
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
    settleStartup();
    await page.unroute(status);
    await page.unroute(issuance);
    await context.unroute(`https://${host}/**`);
    await page.reload();
  }
}
