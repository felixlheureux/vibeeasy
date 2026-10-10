import { expect, type Page } from "@playwright/test";

/** Real BFF/Platform/PostgreSQL writes; only acknowledgement/failure injection is synthetic. */
export async function reviewProjectDatabaseSettings(
  page: Page,
  projectIds: readonly [string, string],
  chooseAppearance: (page: Page, dark: boolean) => Promise<void>,
) {
  const original = page.url();
  const viewport = page.viewportSize();
  const origin = new URL(original).origin;
  let writes = 0;
  const countWrites = (request: import("@playwright/test").Request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/database/enable")
    )
      writes++;
  };
  page.on("request", countWrites);
  try {
    for (const [index, projectId] of projectIds.entries()) {
      const enablePath = `**/api/projects/${projectId}/database/enable`;
      await page.goto(`${origin}/projects/${projectId}/settings`);
      await expect(
        page.getByRole("heading", { name: "Database", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Off", { exact: true })).toBeVisible();
      for (const dark of [false, true]) {
        await chooseAppearance(page, dark);
        await expect(
          page.locator('[data-slot="dropdown-menu-content"]'),
        ).toBeHidden();
        for (const width of [1280, 375, 320]) {
          await page.setViewportSize({ width, height: 812 });
          const settings = page.getByRole("link", {
            name: "Settings",
            exact: true,
          });
          await expect(settings).toHaveAttribute("aria-current", "page");
          const button = page.getByRole("button", { name: "Enable database" });
          await button.focus();
          await page.keyboard.press("Tab");
          await page.keyboard.press("Shift+Tab");
          await expect(button).toBeFocused();
          expect(
            await button.evaluate(
              (element) => getComputedStyle(element).boxShadow,
            ),
          ).not.toBe("none");
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          const contrast = await page
            .locator('section[aria-labelledby="database-heading"]')
            .evaluate((section) => {
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 1;
              const context = canvas.getContext("2d");
              if (!context) throw new Error("Missing color canvas");
              return Array.from(
                section.querySelectorAll("p, h2, dt, dd, button"),
              )
                .filter((element) => element.textContent)
                .map((element) => {
                  let ancestor: Element | null = element;
                  while (
                    ancestor &&
                    getComputedStyle(ancestor).backgroundColor ===
                      "rgba(0, 0, 0, 0)"
                  )
                    ancestor = ancestor.parentElement;
                  const [background = 0, foreground = 0] = [
                    ancestor
                      ? getComputedStyle(ancestor).backgroundColor
                      : "white",
                    getComputedStyle(element).color,
                  ].map((color) => {
                    context.clearRect(0, 0, 1, 1);
                    context.fillStyle = color;
                    context.fillRect(0, 0, 1, 1);
                    const linear = Array.from(
                      context.getImageData(0, 0, 1, 1).data,
                    )
                      .slice(0, 3)
                      .map((value) => {
                        const n = value / 255;
                        return n <= 0.04045
                          ? n / 12.92
                          : ((n + 0.055) / 1.055) ** 2.4;
                      });
                    return (
                      (linear[0] ?? 0) * 0.2126 +
                      (linear[1] ?? 0) * 0.7152 +
                      (linear[2] ?? 0) * 0.0722
                    );
                  });
                  return (
                    (Math.max(foreground, background) + 0.05) /
                    (Math.min(foreground, background) + 0.05)
                  );
                });
            });
          expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5);
          await page.screenshot({
            path: `/tmp/vibeeasy-284-${index}-${dark ? "dark" : "light"}-${width}.png`,
            fullPage: true,
          });
        }
      }
      await page.route(enablePath, (route) =>
        route.fulfill({
          status: 403,
          contentType: "application/json",
          body: "{}",
        }),
      );
      await page.getByRole("button", { name: "Enable database" }).click();
      await expect(page.getByRole("alert")).toContainText("do not have access");
      await page.unroute(enablePath);
      let release: () => void = () => {};
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(enablePath, async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await pending;
        if (index === 1) await route.abort("failed");
        else await route.fulfill({ response });
      });
      const before = writes;
      await page.getByRole("button", { name: "Enable database" }).focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("button", { name: "Enabling database…" }),
      ).toBeDisabled();
      await page.keyboard.press("Enter");
      release();
      await expect(page.getByText("On", { exact: true })).toBeVisible();
      await expect(
        page.getByText("Database enabled.", { exact: true }),
      ).toBeFocused();
      expect(writes - before).toBe(1);
      await expect(
        page.getByRole("button", { name: /enable database|disable/i }),
      ).toHaveCount(0);
      await page.unroute(enablePath);
      const resource = await page.request.get(
        `${origin}/api/projects/${projectId}`,
      );
      expect(resource.status()).toBe(200);
      expect((await resource.json()).database_enabled).toBe(true);
      await page.reload();
      await expect(page.getByText("On", { exact: true })).toBeVisible();
    }
  } finally {
    page.off("request", countWrites);
    for (const projectId of projectIds)
      await page.unroute(`**/api/projects/${projectId}/database/enable`);
    await chooseAppearance(page, false);
    if (viewport) await page.setViewportSize(viewport);
    await page.goto(original);
  }
}
