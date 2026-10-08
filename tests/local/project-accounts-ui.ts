import { chromium, expect } from "@playwright/test";
import { dashboardDevelopmentProfile } from "@vibeeasy/config";
import { newId } from "@vibeeasy/contracts";

// Real dashboard/Chromium with synthetic read fixtures; retained Account/Security
// and real Database mutations are covered by control-panel-smoke.ts.
const origin = dashboardDevelopmentProfile("local").dashboardUrl;
const projectId = newId("project");
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const accountsRequests: string[] = [];
page.on("request", (request) => {
  if (new URL(request.url()).pathname.includes("/accounts/"))
    accountsRequests.push(request.method());
});
try {
  await page.route(`${origin}/api/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown;
    if (path === "/api/identity")
      body = { authenticated: true, accountScope: "a".repeat(64) };
    else if (path === "/api/account") body = { email: "human@example.com" };
    else if (path === `/api/projects/${projectId}/deployments`)
      body = { deployments: [], has_more: false, next_cursor: null };
    else if (path === `/api/projects/${projectId}/production`)
      body = { current: null, desired: null, latest: null };
    else if (path === `/api/projects/${projectId}`)
      body = {
        id: projectId,
        object: "project",
        name: "Settings fixture 長い 🦊",
        slug: "settings-fixture",
        database_enabled: false,
        accounts_enabled: true,
        created_at: "2026-10-01T00:00:00Z",
        updated_at: "2026-10-01T00:00:00Z",
        last_activity_at: "2026-10-01T00:00:00Z",
      };
    else throw new Error("Unexpected Settings fixture route");
    await route.fulfill({ json: body });
  });
  await page.goto(`${origin}/projects/${projectId}/settings`);
  for (const dark of [false, true]) {
    await page.evaluate(
      (enabled) => document.documentElement.classList.toggle("dark", enabled),
      dark,
    );
    for (const width of [1280, 375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(
        page.getByRole("heading", { name: "Database", exact: true }),
      ).toBeVisible();
      const button = page.getByRole("button", { name: "Enable database" });
      await button.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(button).toBeFocused();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await expect(
        page.getByRole("button", {
          name: /first.*user|reset.*password|credentials/i,
        }),
      ).toHaveCount(0);
      await expect(
        page.locator('input[type="password"], input[type="email"]'),
      ).toHaveCount(0);
    }
  }
  await page.getByRole("link", { name: "Deployments", exact: true }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Database", exact: true }),
  ).toBeVisible();
  expect(accountsRequests).toEqual([]);
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });

  // APIRequestContext bypasses browser fixtures: exercise actual local Worker denial.
  for (const target of ["working", "live"]) {
    for (const suffix of ["", "/first-user", "/reset-password"]) {
      const response = await context.request.fetch(
        `${origin}/api/projects/${projectId}/accounts/${target}${suffix}`,
        {
          method: suffix ? "POST" : "GET",
          headers: { Origin: origin },
          ...(suffix
            ? { data: { password: "synthetic retired credential" } }
            : {}),
        },
      );
      expect(response.status()).toBe(404);
      expect(response.headers()["cache-control"]).toBe("no-store");
      expect(response.headers().location).toBeUndefined();
      expect(await response.text()).not.toContain(
        "synthetic retired credential",
      );
      await response.dispose();
    }
  }
  console.log(
    "Local Settings retirement proof passed (Chromium desktop/mobile light/dark, keyboard, navigation/reload, no App-account reads/storage, actual BFF 404).",
  );
} finally {
  await context.close();
  await browser.close();
}
