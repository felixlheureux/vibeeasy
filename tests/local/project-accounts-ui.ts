import { chromium, expect } from "@playwright/test";
import { dashboardDevelopmentProfile } from "@vibeeasy/config";
import {
  newId,
  type ProjectAccountCreate,
  type ProjectAccountStatus,
} from "@vibeeasy/contracts";

// Real dashboard/Chromium; HTTP fixtures intentionally own failure injection.
// Backend proof is the separate project-accounts PostgreSQL integration suite.
const origin = dashboardDevelopmentProfile("local").dashboardUrl;
const projectId = newId("project");
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
let working: ProjectAccountStatus = {
  target: "working",
  capability: true,
  state: "available",
};
let live: ProjectAccountStatus = {
  target: "live",
  capability: true,
  state: "unavailable",
  reason: "not_released",
};
let identityScope = "a".repeat(64);
let createCalls = 0;
let resetCalls = 0;
let credential: ProjectAccountCreate | undefined;
let pendingResetPassword = "";
const consoleMessages: string[] = [];
page.on("console", (message) => consoleMessages.push(message.text()));
try {
  await page.route(`${origin}/api/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown;
    if (path === "/api/identity")
      body = { authenticated: true, accountScope: identityScope };
    else if (path === "/api/account") body = { email: "human@example.com" };
    else if (path.endsWith("/accounts/working/first-user")) {
      createCalls++;
      credential = route.request().postDataJSON() as ProjectAccountCreate;
      working = {
        target: "working",
        capability: true,
        state: "created",
        email: credential.email,
        recovery: { state: "ready", version: 0 },
      };
      await route.fulfill({ status: 204 });
      return;
    } else if (path.endsWith("/accounts/working/reset-password")) {
      resetCalls++;
      const input = route.request().postDataJSON() as {
        password: string;
        expected_version: number;
      };
      expect(input.expected_version).toBe(0);
      pendingResetPassword = input.password;
      working = { ...working, recovery: { state: "ready", version: 1 } };
      await route.abort("failed");
      return;
    } else if (path.endsWith("/accounts/working")) body = working;
    else if (path.endsWith("/accounts/live")) body = live;
    else if (path === `/api/projects/${projectId}`)
      body = {
        id: projectId,
        object: "project",
        name: "Accounts fixture 長い 🦊",
        slug: "accounts-fixture",
        database_enabled: true,
        created_at: "2026-10-01T00:00:00Z",
        updated_at: "2026-10-01T00:00:00Z",
        last_activity_at: "2026-10-01T00:00:00Z",
      };
    else throw new Error("Unexpected Accounts UI fixture route");
    await route.fulfill({ json: body });
  });
  await page.goto(`${origin}/projects/${projectId}/settings`);
  const workingRegion = page.getByRole("region", { name: "Working · Private" });
  await expect(
    page.getByRole("heading", { name: "Database", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create first Live user" }),
  ).toBeDisabled();
  for (const dark of [false, true]) {
    await page.evaluate(
      (enabled) => document.documentElement.classList.toggle("dark", enabled),
      dark,
    );
    for (const width of [1280, 375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      const create = workingRegion.getByRole("button", {
        name: "Create first user",
      });
      await create.focus();
      await page.keyboard.press("Enter");
      await expect(
        workingRegion.getByLabel("Email", { exact: true }),
      ).toHaveValue("human@example.com");
      await expect(
        workingRegion.getByRole("button", { name: "Create account" }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `/tmp/vibeeasy-318-${dark ? "dark" : "light"}-${width}.png`,
        fullPage: true,
      });
      await workingRegion
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
    }
  }
  await workingRegion
    .getByRole("button", { name: "Create first user" })
    .click();
  await workingRegion.getByRole("button", { name: "Create account" }).click();
  expect(createCalls).toBe(0);
  await workingRegion.getByLabel("Name", { exact: true }).fill("First 人");
  await workingRegion.getByLabel("Email", { exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(
    workingRegion.getByText(/Account created\. Save this password/),
  ).toBeVisible();
  expect(createCalls).toBe(1);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  const password = credential?.password ?? "missing";
  expect(/^[A-Za-z0-9_-]{32}$/.test(password)).toBe(true);
  expect((await workingRegion.locator("code").textContent()) === password).toBe(
    true,
  );
  await expect(workingRegion.getByRole("status")).toBeFocused();
  expect(
    await page.evaluate(
      (secret) =>
        JSON.stringify({ ...localStorage, ...sessionStorage }).includes(secret),
      password,
    ),
  ).toBe(false);
  await page.setViewportSize({ width: 1280, height: 812 });
  await page.getByRole("link", { name: "Guide", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Guide", exact: true }),
  ).toBeVisible();
  expect(
    await page
      .locator("body")
      .textContent()
      .then((text) => text?.includes(password)),
  ).toBe(false);
  await page.goBack();
  await expect(
    workingRegion.getByRole("button", { name: "Reset first user password" }),
  ).toBeVisible();
  expect(
    await page
      .locator("body")
      .textContent()
      .then((text) => text?.includes(password)),
  ).toBe(false);
  await workingRegion
    .getByRole("button", { name: "Reset first user password" })
    .click();
  await workingRegion
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  expect(resetCalls).toBe(0);
  await workingRegion.getByRole("checkbox").check();
  await workingRegion
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(
    workingRegion.getByText(/Account status cannot confirm this password/),
  ).toBeVisible();
  expect(
    pendingResetPassword.length === 32 && pendingResetPassword !== password,
  ).toBe(true);
  await workingRegion
    .getByRole("button", { name: "Check account status" })
    .click();
  expect(resetCalls).toBe(1);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  // Focus verification discovers a different account without navigating the shell.
  identityScope = "b".repeat(64);
  const identityRead = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/identity",
  );
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  await identityRead;
  await expect(
    workingRegion.getByRole("button", { name: "Reset first user password" }),
  ).toBeVisible();
  expect(
    await page
      .locator("body")
      .textContent()
      .then((text) => text?.includes(pendingResetPassword)),
  ).toBe(false);
  await page.reload();
  await expect(
    workingRegion.getByRole("button", { name: "Reset first user password" }),
  ).toBeVisible();
  expect(
    await page
      .locator("body")
      .textContent()
      .then((text) => text?.includes(pendingResetPassword)),
  ).toBe(false);
  working = {
    target: "working",
    capability: true,
    state: "unavailable",
    reason: "not_ready",
  };
  live = {
    target: "live",
    capability: false,
    state: "unavailable",
    reason: "accounts_disabled",
  };
  await page.reload();
  await expect(workingRegion.getByText(/Working is stopped/)).toBeVisible();
  await expect(
    page.getByText("This app does not support managed accounts."),
  ).toBeVisible();
  expect(
    consoleMessages.some(
      (message) =>
        message.includes(password) || message.includes(pendingResetPassword),
    ),
  ).toBe(false);
  console.log(
    "Task 318 Chromium UI fixture passed: 1280/375/320px light/dark reflow, keyboard/single submission, confirmation, fresh 32-character credentials, navigation/focus/reload teardown, network-loss unknown reset without replay, no credential logs/storage. HTTP is synthetic; no backend/cloud acceptance claim.",
  );
} finally {
  await context.close();
  await browser.close();
}
