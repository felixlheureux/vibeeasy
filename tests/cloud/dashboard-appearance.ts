import { expect, type Page } from "@playwright/test";

// Shared local/hosted DOM proof. No credentials, fixtures or backend substitutions.
export async function reviewDashboardAppearance(page: Page) {
  const original = page.url();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Appearance", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "System", exact: true }),
  ).toBeChecked();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  const light = page.getByRole("radio", { name: "Light", exact: true });
  await light.focus();
  await page.keyboard.press("Space");
  await expect(light).toBeFocused();
  await expect(light).toBeChecked();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.reload();
  await expect(light).toBeChecked();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  const otherTab = await page.context().newPage();
  try {
    await otherTab.goto(page.url());
    await expect(otherTab.locator("html")).toHaveClass(/dark/);
    await expect(
      otherTab.getByRole("radio", { name: "Dark", exact: true }),
    ).toBeChecked();
    await otherTab.getByRole("radio", { name: "Light", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "Light", exact: true }),
    ).toBeChecked();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  } finally {
    await otherTab.close();
  }
  await page.getByRole("radio", { name: "System", exact: true }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  expect(new URL(page.url()).pathname).toBe("/account/appearance");
  await page.keyboard.press("Escape");
  // Account utilities use the same menu on mobile.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("radio", { name: "System", exact: true }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(original);
}
