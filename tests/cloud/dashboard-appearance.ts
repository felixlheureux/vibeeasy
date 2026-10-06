import { expect, type Page } from "@playwright/test";

// Shared local/hosted DOM proof. No credentials, fixtures or backend substitutions.
export async function reviewDashboardAppearance(page: Page) {
  const pathname = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "System", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  const light = page.getByRole("menuitemradio", { name: "Light", exact: true });
  await light.focus();
  await page.keyboard.press("Enter");
  await expect(light).toBeFocused();
  await expect(light).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(light).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  const otherTab = await page.context().newPage();
  try {
    await otherTab.goto(page.url());
    await otherTab
      .getByRole("button", { name: "Account", exact: true })
      .click();
    await expect(otherTab.locator("html")).toHaveClass(/dark/);
    await expect(
      otherTab.getByRole("menuitemradio", { name: "Dark", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await otherTab
      .getByRole("menuitemradio", { name: "Light", exact: true })
      .click();
    await expect(
      page.getByRole("menuitemradio", { name: "Light", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  } finally {
    await otherTab.close();
  }
  await page
    .getByRole("menuitemradio", { name: "System", exact: true })
    .click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  expect(new URL(page.url()).pathname).toBe(pathname);
  await page.keyboard.press("Escape");
  // Account utilities use the same menu on mobile.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page
    .getByRole("menuitemradio", { name: "System", exact: true })
    .click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Account", exact: true }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
}
