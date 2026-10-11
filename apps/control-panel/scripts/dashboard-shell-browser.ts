import { expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { buildPreviewHost, newId } from "@vibeeasy/contracts";
import { creationCatalogFixture } from "../src/features/project-creation/catalog-fixture.js";
import { reviewAccessibleShell } from "./design-accessibility-browser.js";

/** Actual compiled SPA with bounded HTTP fixtures; no backend/provider claim. */
export async function reviewDashboardShell(page: Page, origin: string) {
  const projectId = newId("project");
  const name = "A very long Project name with readable context 長い 🦊 ".repeat(
    3,
  );
  const project = {
    id: projectId,
    object: "project",
    name,
    slug: "long-project-name",
    database_enabled: false,
    created_at: "2026-10-09T00:00:00Z",
    updated_at: "2026-10-09T00:00:00Z",
    last_activity_at: "2026-10-09T00:00:00Z",
  };
  const prefix = getEnvironmentConfig("local").previewHostPrefix;
  if (prefix !== "prj-" && prefix !== "project-")
    throw new Error("Unsupported local preview prefix");
  const host = buildPreviewHost(
    projectId,
    getEnvironmentConfig("local").previewDomain,
    prefix,
  );
  const capability = `https://${host}/s/shell-fixture`;
  const calls: string[] = [];
  let signOuts = 0;
  let identityUnavailable = false;
  let releaseSignOut: (() => void) | undefined;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    if (path === "/api/identity")
      return route.fulfill(
        identityUnavailable
          ? { status: 503, json: {} }
          : { json: { authenticated: true, accountScope: "a".repeat(64) } },
      );
    if (path === "/api/sign-out") {
      signOuts++;
      await new Promise<void>((resolve) => {
        releaseSignOut = resolve;
      });
      return route.fulfill({ status: 503, json: {} });
    }
    if (path === "/api/account")
      return route.fulfill({
        json: { email: `${"long-readable-email".repeat(10)}@example.invalid` },
      });
    if (path === "/api/project-creation")
      return route.fulfill({ json: creationCatalogFixture });
    if (path === "/api/projects")
      return route.fulfill({
        json: {
          object: "list",
          data: [project],
          has_more: false,
          next_cursor: null,
          url: "/v1/projects",
        },
      });
    if (path === `/api/projects/${projectId}`)
      return route.fulfill({ json: project });
    if (path === `/api/projects/${projectId}/production`)
      return route.fulfill({
        json: {
          object: "production",
          project_id: projectId,
          production_url: null,
          current: null,
          desired: null,
          latest: null,
        },
      });
    if (path === `/api/projects/${projectId}/deployments`)
      return route.fulfill({
        json: {
          object: "list",
          data: [],
          has_more: false,
          url: `/v1/projects/${projectId}/deployments`,
        },
      });
    if (path === `/api/projects/${projectId}/workspace`)
      return route.fulfill({
        json: {
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        },
      });
    if (path === `/api/projects/${projectId}/workspace/preview-url`)
      return route.fulfill({ json: { preview_url: capability } });
    throw new Error(
      `Unexpected shell fixture request: ${request.method()} ${path}`,
    );
  });
  await page.context().route(`https://${host}/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><h1>Shell frame fixture</h1><input aria-label='In-frame state'>",
    }),
  );

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 375, height: 812 },
    { width: 320, height: 568 },
    { width: 640, height: 360 },
    { width: 1024, height: 240 },
  ]) {
    await page.setViewportSize(viewport);
    for (const dark of [false, true]) {
      await page.goto(`${origin}/projects/${projectId}?app=working`);
      await expect(page.getByRole("heading", { name })).toBeVisible();
      const frame = page.frameLocator('iframe[title="Working app"]');
      await expect(
        frame.getByRole("heading", { name: "Shell frame fixture" }),
      ).toBeVisible();
      await frame.getByLabel("In-frame state").fill("retained");
      const frameHandle = await page
        .locator('iframe[title="Working app"]')
        .elementHandle();
      const triggerHandle = await page
        .getByRole("button", { name: "Account", exact: true })
        .elementHandle();
      const before = [...calls];
      await page.getByRole("button", { name: "Set up your agent" }).click();
      await expect(
        page.getByRole("region", { name: "Assistant handoff" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Hide agent setup" }).click();
      await expect(frame.getByLabel("In-frame state")).toHaveValue("retained");
      expect(
        await frameHandle?.evaluate(
          (node) =>
            node === document.querySelector('iframe[title="Working app"]'),
        ),
      ).toBe(true);
      expect(calls).toEqual(before);
      await page.evaluate(
        (enabled) => document.documentElement.classList.toggle("dark", enabled),
        dark,
      );
      const account = page.getByRole("button", {
        name: "Account",
        exact: true,
      });
      await expect(account).toHaveCount(1);
      await account.focus();
      await page.keyboard.press("Enter");
      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      const bounds = await menu.boundingBox();
      expect(bounds).not.toBeNull();
      if (bounds) {
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
      }
      await page.keyboard.press("Escape");
      await expect(account).toBeFocused();
      await expect(menu).toBeHidden();
      const target = await account.boundingBox();
      expect(target?.width).toBeGreaterThanOrEqual(44);
      expect(target?.height).toBeGreaterThanOrEqual(44);
      if (viewport.width < 768) {
        const navigation = page.getByRole("button", {
          name: "Open navigation",
        });
        await navigation.focus();
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("dialog", { name: "Navigation" }),
        ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(navigation).toBeFocused();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      } else {
        const nav = page.getByRole("navigation", { name: "Global navigation" });
        await expect(
          nav.getByRole("link", { name: "Projects", exact: true }),
        ).toHaveAttribute("aria-current", "page");
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
        await nav.getByRole("link", { name: "Guide", exact: true }).hover();
        const header = await page.locator("body header").first().boundingBox();
        expect(header?.width).toBe(80);
        await expect(
          page.getByRole("button", { name: "Open navigation" }),
        ).toBeHidden();
        const link = nav.getByRole("link", { name: "Projects", exact: true });
        const icon = await link.locator("svg").boundingBox();
        const label = await link.locator("span").boundingBox();
        expect(icon && label && icon.y + icon.height <= label.y).toBe(true);
      }
      await page.setViewportSize({
        width: viewport.width < 768 ? 1440 : 375,
        height: 812,
      });
      await expect(account).toBeVisible();
      expect(
        await triggerHandle?.evaluate(
          (element) =>
            element === document.querySelector('[aria-label="Account"]'),
        ),
      ).toBe(true);
      expect(
        await frameHandle?.evaluate(
          (element) =>
            element === document.querySelector('iframe[title="Working app"]'),
        ),
      ).toBe(true);
      await expect(frame.getByLabel("In-frame state")).toHaveValue("retained");
      expect(calls).toEqual(before);
      await page.setViewportSize(viewport);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(new URL(page.url()).search).toBe("?app=working");
      await frameHandle?.dispose();
      await triggerHandle?.dispose();
    }
  }

  // A Sheet opened before resize remains one modal until dismissed. Its hidden
  // trigger cannot receive Escape focus; the now-visible home link receives it.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("link", { name: "VibeEasy Projects" }),
  ).toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Guide", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Guide", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("main")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  expect(new URL(page.url()).search).toBe("?app=working");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Security" }).click();
  const password = page.getByLabel("Current password");
  await password.focus();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(password).toBeFocused();
  await expect(
    page
      .getByRole("navigation", { name: "Global navigation" })
      .locator('[aria-current="page"]'),
  ).toHaveCount(0);

  // Reopen a retained Account popup after appearance navigation/back, then
  // Escape as soon as it is visible, while its opening animation can be active.
  await page.goto(`${origin}/guide`);
  for (let sample = 0; sample < 3; sample++) {
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Appearance" }).click();
    await expect(
      page.getByRole("radio", { name: "System", exact: true }),
    ).toBeChecked();
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: "Guide", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Account", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Account", exact: true }),
    ).toBeFocused();
  }

  // Actual compiled settings/reading surfaces, with synthetic long identity text.
  for (const dark of [false, true]) {
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    for (const width of [1440, 375, 320, 640]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [
        "/account",
        "/account/appearance",
        "/account/security",
        "/guide",
      ]) {
        await page.goto(`${origin}${path}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        if (dark) await expect(page.locator("html")).toHaveClass(/dark/);
        else await expect(page.locator("html")).not.toHaveClass(/dark/);
        if (path === "/guide") await reviewAccessibleShell(page);
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true);
        if (path === "/account")
          await expect(
            page.getByText(
              `${"long-readable-email".repeat(10)}@example.invalid`,
              { exact: true },
            ),
          ).toBeVisible();
        if (path === "/account/appearance") {
          await expect(
            page.getByRole("radio", { name: "System", exact: true }),
          ).toBeChecked();
          await page.getByRole("radio", { name: "Light", exact: true }).focus();
          await expect(
            page.getByRole("radio", { name: "Light", exact: true }),
          ).toBeFocused();
        }
        if (path === "/account/security") {
          await page.getByLabel("Current password").focus();
          await expect(page.getByLabel("Current password")).toBeFocused();
          await expect(page.getByLabel("Current password")).toHaveValue("");
        }
        if (path === "/guide") {
          const disclosure = page.locator("summary", {
            hasText: "Connect your AI assistant",
          });
          await disclosure.focus();
          await page.keyboard.press("Enter");
          await expect(
            page.getByRole("radio", { name: "ChatGPT", exact: true }),
          ).toBeVisible();
          await expect
            .poll(() =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            )
            .toBe(true);
        }
      }
    }
  }

  // Enter an old bookmark from a known prior history entry. Only the canonical
  // viewer issues a capability; Back returns directly to that prior page.
  await page.goto(`${origin}/guide`);
  const issuedBeforeAlias = calls.filter((call) =>
    call.endsWith("/workspace/preview-url"),
  ).length;
  await page.evaluate((path) => {
    window.location.href = path;
  }, `/projects/${projectId}/app?app=live&obsolete=1#old`);
  await expect(page).toHaveURL(`${origin}/projects/${projectId}?app=working`);
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  expect(
    calls.filter((call) => call.endsWith("/workspace/preview-url")).length,
  ).toBe(issuedBeforeAlias + 1);
  await expect(page.locator('iframe[title="Working app"]')).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: /full size|fullscreen|expand/i }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /full size|fullscreen|expand/i }),
  ).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/guide`);
  await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(`${origin}/projects/${projectId}?app=working`);
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();

  for (const path of [
    "/account/security",
    `/projects/${projectId}/deployments`,
    `/projects/${projectId}?app=live`,
    `/projects/${projectId}/app`,
    "/projects/new",
  ]) {
    await page.goto(`${origin}${path}`);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Account", exact: true }),
    ).toBeVisible();
    const destination =
      path === `/projects/${projectId}/app`
        ? `/projects/${projectId}?app=working`
        : path;
    await expect(page).toHaveURL(`${origin}${destination}`);
  }
  await expect(
    page.getByRole("heading", { name: "How would you like to get started?" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Choose the setup myself" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose a starter" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Basic", exact: true }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Project name").fill("Unsaved shell state");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.documentElement.classList.toggle("dark"));
  await expect(page.getByLabel("Project name")).toHaveValue(
    "Unsaved shell state",
  );

  // Keep pending sign-out alive across closing utilities and resizing.
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Signing out…" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(
    page.getByRole("menuitem", { name: "Signing out…" }),
  ).toBeDisabled();
  expect(signOuts).toBe(1);
  identityUnavailable = true;
  releaseSignOut?.();
  // Actual SessionView fails closed when inspection fails: private menus and
  // the dirty Form disappear. The isolated retained-popup unit proof covers
  // unknown action state while identity is outside its parent boundary.
  await expect(
    page.getByRole("heading", { name: "Connection unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account", exact: true }),
  ).toHaveCount(0);
  identityUnavailable = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "How would you like to get started?" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Choose the setup myself" }).click();
  await expect(
    page.getByRole("heading", { name: "Choose a starter" }),
  ).toBeVisible();
  expect(signOuts).toBe(1);
  expect(calls.filter((call) => call.includes("ensure"))).toEqual([]);
  expect(errors).toEqual([]);
}
