import { expect, type Page } from "@playwright/test";
import {
  assistantGuides,
  guideHelp,
  promptRecipes,
} from "../src/features/getting-started/guides.js";

/** Compiled Guide presentation; synthetic identity, no provider connection. */
export async function reviewGuide(
  page: Page,
  origin: string,
  capture?: (page: Page, name: string) => Promise<void>,
) {
  const errors: string[] = [];
  const unexpected: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin !== origin ||
      (url.pathname.startsWith("/api/") && url.pathname !== "/api/identity")
    ) {
      unexpected.push(url.pathname);
      return route.abort();
    }
    if (url.pathname === "/api/identity")
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    return route.continue();
  });
  const reflow = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  for (const width of [1440, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      await page.goto(`${origin}/guide`);
      await expect(
        page.getByRole("heading", { name: "Guide", exact: true }),
      ).toBeVisible();
      await page.evaluate(
        (theme) => localStorage.setItem("vibeeasy-appearance", theme),
        dark ? "dark" : "light",
      );
      await page.reload();
      await expect(page.locator("html")).toHaveClass(dark ? /dark/ : /light/);
      await expect(
        page.getByText(/Guide prompts use placeholders/),
      ).toBeVisible();
      for (const recipe of promptRecipes) {
        await expect(
          page.getByText(recipe.description, { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: `Copy prompt: ${recipe.title}` }),
        ).toBeHidden();
      }
      await reflow();
      await capture?.(page, `initial-${width}-${dark ? "dark" : "light"}`);
      await page.getByRole("link", { name: "Build", exact: true }).click();
      await expect(page).toHaveURL(`${origin}/guide#build`);
      await expect(
        page.getByRole("heading", { name: "Continue and review" }),
      ).toBeInViewport();
      await page.getByRole("link", { name: "Help", exact: true }).click();
      await expect(page).toHaveURL(`${origin}/guide#help`);
      await page.goBack();
      await expect(page).toHaveURL(`${origin}/guide#build`);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Continue and review" }),
      ).toBeInViewport();
      const recipe = promptRecipes[0];
      const summary = page.locator("summary", { hasText: recipe.title });
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(summary).toBeFocused();
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: undefined,
        });
      });
      const copy = page.getByRole("button", {
        name: `Copy prompt: ${recipe.title}`,
      });
      await copy.click();
      await expect(
        page.getByRole("status").filter({ hasText: "Could not copy" }),
      ).toBeVisible();
      await expect(
        copy.locator("../..").getByText(recipe.prompt, { exact: true }),
      ).toBeVisible();
      await reflow();
      await capture?.(page, `copy-failure-${width}-${dark ? "dark" : "light"}`);
      await page.evaluate(() => {
        Reflect.deleteProperty(navigator, "clipboard");
      });
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      await copy.click();
      await expect(copy).toHaveText("Copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        recipe.prompt,
      );
      await copy.click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        recipe.prompt,
      );
      await summary.click();
      await page
        .locator("summary", { hasText: "Connect your AI assistant" })
        .click();
      await expect(
        page.getByText(
          "VibeEasy officially supports ChatGPT and Claude. Other AI assistants are not officially supported and may not work correctly.",
        ),
      ).toBeVisible();
      await expect(page.getByRole("radio")).toHaveCount(3);
      await expect(page.getByRole("radio", { name: "Gemini" })).toHaveCount(0);
      for (const guide of assistantGuides) {
        await page
          .getByRole("radio", { name: guide.name, exact: true })
          .check();
        await expect(
          page.getByText(guide.availability, { exact: true }),
        ).toBeVisible();
        for (const step of guide.steps)
          await expect(page.getByText(step, { exact: true })).toBeVisible();
        if (guide.openUrl) {
          const link = page.getByRole("link", {
            name: guide.openLabel ?? `Open ${guide.name}`,
            exact: true,
          });
          await expect(link).toHaveAttribute("href", guide.openUrl);
          await expect(link).toHaveAttribute("target", "_blank");
          await expect(link).toHaveAttribute("rel", "noopener noreferrer");
          await link.focus();
          await expect(link).toBeFocused();
        }
        await page
          .locator("summary", {
            hasText: "Advanced details and official setup guide",
          })
          .click();
        await expect(
          page.getByRole("link", { name: `Official ${guide.name} guide` }),
        ).toHaveAttribute("href", guide.source);
        await reflow();
        await capture?.(
          page,
          `${guide.id}-${width}-${dark ? "dark" : "light"}`,
        );
      }
      await capture?.(page, `provider-${width}-${dark ? "dark" : "light"}`);
      await page.getByRole("link", { name: "Help", exact: true }).click();
      for (const help of guideHelp) {
        await page.locator("summary", { hasText: help.title }).click();
        await expect(
          page.getByText(help.answer, { exact: true }),
        ).toBeVisible();
      }
      await reflow();
      await capture?.(page, `help-${width}-${dark ? "dark" : "light"}`);
      expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
      expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
        "vibeeasy-appearance",
      ]);
    }
  }
  expect(errors).toEqual([]);
  expect(unexpected).toEqual([]);
}
