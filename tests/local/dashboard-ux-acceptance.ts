import { expect, type Page } from "@playwright/test";
import { promptRecipes } from "../../apps/control-panel/src/features/getting-started/guides.js";

/** Integrated presentation proof. Product reads use the real local BFF and DB. */
export async function reviewDashboardUx(
  page: Page,
  projectId: string,
  email: string,
  chooseAppearance: (page: Page, dark: boolean) => Promise<void>,
) {
  const original = page.url();
  const origin = new URL(original).origin;
  const originalViewport = page.viewportSize();
  const matrix = [
    { width: 1440, height: 900, dark: false },
    { width: 1280, height: 720, dark: true },
    { width: 375, height: 812, dark: false },
    { width: 375, height: 812, dark: true },
  ];
  const routes = [
    ["/", "projects"],
    ["/guide", "guide"],
    [`/projects/${projectId}`, "working"],
    [`/projects/${projectId}?app=live`, "live-unpublished"],
    [`/projects/${projectId}/deployments`, "deployments-empty"],
    ["/account", "account"],
    ["/account/security", "security"],
    ["/account/appearance", "appearance"],
  ] as const;
  try {
    for (const viewport of matrix) {
      await page.setViewportSize(viewport);
      await chooseAppearance(page, viewport.dark);
      for (const [path, name] of routes) {
        await page.goto(new URL(path, origin).href);
        await expect(page.getByRole("main")).toHaveCount(1);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        if (name === "projects")
          await expect(page.getByRole("table")).toBeVisible();
        if (name === "guide") {
          const recipe = promptRecipes.find(
            (recipe) => recipe.id === "continue-project",
          );
          if (!recipe)
            throw new Error("Missing Continue existing Project recipe");
          const disclosure = page.locator("summary").filter({
            has: page.getByText(recipe.title, { exact: true }),
          });
          await disclosure.focus();
          await page.keyboard.press("Enter");
          const copy = page.getByRole("button", {
            name: `Copy prompt: ${recipe.title}`,
          });
          await copy.focus();
          await page.keyboard.press("Enter");
          await expect(copy).toHaveText("Copied");
          expect(
            await page.evaluate(() => navigator.clipboard.readText()),
          ).toBe(recipe.prompt);
          expect(recipe.prompt).not.toMatch(
            /MCP|Sandbox|checkpoint|HMR|Worker|D1|KV/,
          );
        }
        if (name === "working") {
          await expect(page.getByText("Your app is resting")).toBeVisible();
          await expect(
            page.getByRole("link", { name: "Working · Private" }),
          ).toHaveAttribute("aria-current", "page");
          await expect(
            page.getByRole("button", { name: /Copy|Share/ }),
          ).toHaveCount(0);
          await expect(
            page.getByRole("region", { name: "Working", exact: true }),
          ).toContainText("Your app is resting");
        }
        if (name === "live-unpublished") {
          await expect(
            page.getByText("Not published yet", { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole("link", { name: "Open live app" }),
          ).toHaveCount(0);
        }
        if (name === "deployments-empty")
          await expect(page.getByText("No deployments yet")).toBeVisible();
        if (name === "account")
          await expect(page.getByText(email, { exact: true })).toBeVisible();
        if (name === "security") {
          for (const label of [
            "Current password",
            "New password",
            "Confirm new password",
          ])
            await expect(page.getByLabel(label, { exact: true })).toHaveValue(
              "",
            );
          await expect(
            page.getByRole("button", {
              name: "Sign out other sessions",
              exact: true,
            }),
          ).toBeVisible();
        }
        if (name === "appearance")
          await expect(
            page.getByRole("radio", {
              name: viewport.dark ? "Dark" : "Light",
              exact: true,
            }),
          ).toBeChecked();
        const mainBox = await page.getByRole("main").boundingBox();
        if (!mainBox) throw new Error("Missing main content geometry");
        const contentCenter = mainBox.x + mainBox.width / 2;
        if (path.startsWith("/account")) {
          const setting = page.getByRole("navigation", {
            name: "Account settings",
          });
          const settingBox = await setting.boundingBox();
          expect(
            settingBox &&
              Math.abs(settingBox.x + settingBox.width / 2 - contentCenter) <=
                1,
          ).toBeTruthy();
          const selected = page
            .getByRole("navigation", { name: "Account settings" })
            .locator('[aria-current="page"]');
          await expect(selected).toHaveCount(1);
          await expect(selected).toHaveCSS("text-decoration-line", "underline");
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const canvas = await page.locator("#main > div > div").boundingBox();
        expect(canvas).not.toBeNull();
        if (canvas) {
          expect(canvas.width).toBeLessThanOrEqual(1280);
          expect(
            Math.abs(canvas.x + canvas.width / 2 - contentCenter),
          ).toBeLessThanOrEqual(1);
        }
        expect(await page.getByRole("main").innerText()).not.toMatch(
          /\/s\/|preview tokens|provider IDs|Sandbox|checkpoint|HMR|Workflow/,
        );
        const account = page.getByRole("button", {
          name: "Account",
          exact: true,
        });
        await account.focus();
        await page.keyboard.press("Enter");
        for (const destination of [
          "Account",
          "Security",
          "Appearance",
          "Sign out",
        ])
          await expect(
            page.getByRole("menuitem", { name: destination, exact: true }),
          ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(account).toBeFocused();
        await expect(page.getByRole("menu")).toBeHidden();
        if (viewport.width === 375) {
          const navigation = page.getByRole("button", {
            name: "Open navigation",
          });
          await navigation.focus();
          await page.keyboard.press("Enter");
          const dialog = page.getByRole("dialog", { name: "Navigation" });
          await expect(
            dialog.getByRole("link", { name: "Projects", exact: true }),
          ).toBeVisible();
          await expect(
            dialog.getByRole("link", { name: "Guide" }),
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(navigation).toBeFocused();
        } else {
          const navigation = page.getByRole("navigation", {
            name: "Global navigation",
          });
          await expect(
            navigation.getByRole("link", { name: "Projects", exact: true }),
          ).toBeVisible();
          await expect(
            navigation.getByRole("link", { name: "Guide" }),
          ).toBeVisible();
        }
        await page.screenshot({
          path: `/tmp/task269-${name}-${viewport.width}-${viewport.dark ? "dark" : "light"}.png`,
          fullPage: true,
        });
      }
      console.log(
        `Dashboard UX matrix passed: ${viewport.width}px ${viewport.dark ? "dark" : "light"}, eight routes, keyboard menus, clipboard and reflow.`,
      );
    }
  } finally {
    if (originalViewport) await page.setViewportSize(originalViewport);
    await chooseAppearance(page, false);
    await page.goto(original);
  }
}
