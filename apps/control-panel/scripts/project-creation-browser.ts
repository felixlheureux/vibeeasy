import { expect, type Page } from "@playwright/test";
import { newId } from "@vibeeasy/contracts";
import { PROJECT_CREATION_PRESENTATION } from "../../platform/src/projects/creation-catalog.js";
import { assistantGuides } from "../src/features/getting-started/guides.js";
import { buildNewProjectPrompt } from "../src/features/getting-started/project-prompt.js";
import { creationCatalogFixture } from "../src/features/project-creation/catalog-fixture.js";

/** Actual compiled UI with synthetic policy + current server copy; no backend proof. */
export async function reviewProjectCreation(
  page: Page,
  origin: string,
  capture?: (name: string) => Promise<void>,
) {
  const catalog = {
    templates: creationCatalogFixture.templates.map((entry) => ({
      ...entry,
      ...PROJECT_CREATION_PRESENTATION[entry.key],
    })),
  };
  const project = {
    id: newId("project"),
    object: "project",
    name: "Synthetic Project",
    slug: "synthetic-project",
    database_enabled: false,
    created_at: "2026-10-09T00:00:00Z",
    updated_at: "2026-10-09T00:00:00Z",
    last_activity_at: "2026-10-09T00:00:00Z",
  };
  let catalogState: "ready" | "error" | "loading" = "ready";
  let writeState: "success" | "pending" | "unknown" | "conflict" = "success";
  let releaseCatalog: (() => void) | undefined;
  let releaseWrite: (() => void) | undefined;
  let writes = 0;
  let catalogReads = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const acceptUnload = async (dialog: import("@playwright/test").Dialog) => {
    if (dialog.type() === "beforeunload") await dialog.accept();
    else await dialog.dismiss();
  };
  page.on("dialog", acceptUnload);
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/identity")
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    if (path === "/api/account")
      return route.fulfill({ json: { email: "synthetic@example.com" } });
    if (path === "/api/project-creation") {
      catalogReads++;
      if (catalogState === "loading")
        await new Promise<void>((resolve) => {
          releaseCatalog = resolve;
        });
      return catalogState === "error"
        ? route.fulfill({ status: 400, json: {} })
        : route.fulfill({ json: catalog });
    }
    if (path === "/api/projects" && request.method() === "POST") {
      writes++;
      const input = request.postDataJSON();
      expect(Object.keys(input).sort()).toEqual([
        "database_enabled",
        "description",
        "name",
        "template",
      ]);
      if (writeState === "pending")
        await new Promise<void>((resolve) => {
          releaseWrite = resolve;
        });
      if (writeState === "unknown") return route.abort();
      if (writeState === "conflict")
        return route.fulfill({ status: 409, json: {} });
      return route.fulfill({
        status: 201,
        json: {
          ...project,
          name: input.name,
          description: input.description,
          database_enabled: input.database_enabled,
        },
      });
    }
    if (path === "/api/projects")
      return route.fulfill({
        json: {
          object: "list",
          url: "/v1/projects",
          data: [],
          has_more: false,
          next_cursor: null,
        },
      });
    throw new Error(
      `Unexpected creation fixture request: ${request.method()} ${path}`,
    );
  });
  const reflow = async () => {
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  };
  const shot = async (name: string) => {
    await reflow();
    await capture?.(name);
  };
  try {
    for (const width of [1440, 375, 320, 720])
      for (const dark of [false, true]) {
        const prefix = `${width}-${dark ? "dark" : "light"}`;
        await page.setViewportSize({
          width,
          height: width === 720 ? 450 : 900,
        });
        await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
        const beforeCatalog = catalogReads;
        const beforeWrites = writes;
        await page.goto(`${origin}/projects/new`);
        await expect(
          page.getByRole("heading", {
            name: "How would you like to get started?",
          }),
        ).toBeFocused();
        await shot(`${prefix}-method-choice`);
        const ai = page.getByRole("link", {
          name: "Let my AI set it up",
          exact: true,
        });
        await ai.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          "Let my AI set it up",
        );
        await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
        await expect(page.getByRole("textbox")).toHaveCount(0);
        await expect(
          page.getByText(
            "VibeEasy officially supports ChatGPT and Claude. Other AI assistants are not officially supported and may not work correctly.",
          ),
        ).toBeVisible();
        await expect(page.getByRole("radio")).toHaveCount(3);
        await expect(page.getByRole("radio", { name: "Gemini" })).toHaveCount(
          0,
        );
        for (const guide of assistantGuides) {
          await page
            .getByRole("radio", { name: guide.name, exact: true })
            .check();
          await expect(page.getByText(guide.availability)).toBeVisible();
          if (guide.openUrl)
            await expect(
              page.getByRole("link", {
                name: guide.openLabel ?? `Open ${guide.name}`,
              }),
            ).toHaveAttribute("href", guide.openUrl);
        }
        await page.getByRole("radio", { name: "Claude", exact: true }).check();
        await shot(`${prefix}-ai-setup`);
        await page.evaluate(() => {
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: undefined,
          });
        });
        await page.getByRole("button", { name: "Copy prompt" }).click();
        await expect(
          page.getByText(/Could not copy. Select the text above/),
        ).toBeVisible();
        await expect(page.getByText(buildNewProjectPrompt())).toBeVisible();
        await shot(`${prefix}-ai-copy-error`);
        await page.evaluate(() => {
          Reflect.deleteProperty(navigator, "clipboard");
        });
        await page
          .context()
          .grantPermissions(["clipboard-read", "clipboard-write"], { origin });
        await page.getByRole("button", { name: "Already connected" }).click();
        await expect(
          page.getByRole("heading", { name: "3. Send your Project prompt" }),
        ).toBeFocused();
        await page.getByRole("button", { name: "Copy prompt" }).press("Enter");
        await expect(
          page.getByText("Copied—paste it into your assistant."),
        ).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          buildNewProjectPrompt(),
        );
        await expect(page.getByRole("status")).not.toContainText(
          /Connected|Project created|Published/,
        );
        await shot(`${prefix}-ai-connected`);
        await page.reload();
        await expect(
          page.getByRole("button", { name: "Already connected" }),
        ).toBeVisible();
        expect(catalogReads).toBe(beforeCatalog);
        expect(writes).toBe(beforeWrites);
        await page.goBack();
        await expect(
          page.getByRole("heading", {
            name: "How would you like to get started?",
          }),
        ).toBeVisible();
        await page
          .getByRole("link", { name: "Choose the setup myself" })
          .click();

        await expect(
          page.getByRole("heading", { name: "Create a Project", exact: true }),
        ).toBeVisible();
        const radios = page.getByRole("radio");
        await expect(radios).toHaveCount(4);
        await radios.first().focus();
        await page.keyboard.press("ArrowRight");
        await expect(
          page.getByRole("radio", { name: "Basic", exact: true }),
        ).toBeChecked();
        await expect(
          page.getByRole("heading", { name: "Choose a starter" }),
        ).toBeVisible();
        await page
          .getByText("Technical details", { exact: true })
          .first()
          .click();
        await expect(
          page.getByRole("radio", { name: "Basic", exact: true }),
        ).toBeChecked();
        await shot(`${prefix}-starter`);
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        const before = writes;
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await expect(
          page.getByLabel("Project name", { exact: true }),
        ).toBeFocused();
        expect(writes).toBe(before);
        await shot(`${prefix}-invalid-name`);
        const name = "Synthetic Project 長い 🦊 ".repeat(3).trim();
        await page.getByLabel("Project name", { exact: true }).fill(name);
        const idea = page.getByLabel("What do you want to build? (optional)");
        await idea.fill("A private meal planner");
        await idea.press("End");
        await idea.press("Enter");
        await idea.pressSequentially("With a shared shopping list");
        await expect(idea).toHaveValue(
          "A private meal planner\nWith a shared shopping list",
        );
        await expect(
          page.getByRole("heading", { name: "Name your Project" }),
        ).toBeVisible();
        await shot(`${prefix}-name`);
        await page.setViewportSize({
          width: width < 768 ? 1440 : 320,
          height: 450,
        });
        await page.emulateMedia({ colorScheme: dark ? "light" : "dark" });
        await expect(idea).toHaveValue(
          "A private meal planner\nWith a shared shopping list",
        );
        await expect(
          page.getByLabel("Project name", { exact: true }),
        ).toHaveValue(name);
        await page.setViewportSize({ width, height: 360 });
        await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await page.getByRole("button", { name: "Edit name and idea" }).click();
        await expect(idea).toHaveValue(
          "A private meal planner\nWith a shared shopping list",
        );
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await page.getByRole("button", { name: "Edit starter" }).click();
        await expect(
          page.getByRole("heading", { name: "Choose a starter" }),
        ).toBeFocused();
        await expect(
          page.getByRole("radio", { name: "Basic", exact: true }),
        ).toBeChecked();
        await page.getByRole("radio", { name: "App", exact: true }).check();
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Continue", exact: true })
          .click();
        await expect(page.getByRole("checkbox")).toHaveCount(0);
        await expect(
          page.getByText("Database — included and required"),
        ).toBeVisible();
        await shot(`${prefix}-app-review`);
        const create = page.getByRole("button", {
          name: "Create Project",
          exact: true,
        });
        await create.focus();
        await expect(create).toBeInViewport();
        writeState = "pending";
        await create.press("Enter");
        const pending = page.getByRole("button", { name: "Creating Project…" });
        await expect(pending).toBeDisabled();
        await expect(
          page.getByRole("button", { name: "Edit starter" }),
        ).toBeDisabled();
        expect(writes).toBe(before + 1);
        await shot(`${prefix}-pending`);
        writeState = "unknown";
        releaseWrite?.();
        releaseWrite = undefined;
        const check = page.getByRole("button", {
          name: "Check Projects",
          exact: true,
        });
        await expect(check).toBeVisible();
        await expect(create).toBeDisabled();
        await expect(
          page.getByRole("button", { name: "Edit name and idea" }),
        ).toBeDisabled();
        await check.focus();
        await expect(check).toBeInViewport();
        await shot(`${prefix}-unknown`);
        await page.goBack();
        await expect(page.getByRole("alert")).toContainText(
          "Creation is still unconfirmed",
        );
        await expect(create).toBeDisabled();
        expect(writes).toBe(before + 1);
        await check.click();
        await expect(create).toBeEnabled();
        writeState = "conflict";
        await create.click();
        await expect(page.getByRole("alert")).toContainText("conflicts");
        await shot(`${prefix}-conflict`);
        await page.getByRole("button", { name: "Edit name and idea" }).click();
        await expect(idea).toHaveValue(
          "A private meal planner\nWith a shared shopping list",
        );
      }
    catalogState = "loading";
    await page.goto(`${origin}/projects/new?method=manual`);
    await expect(page.getByRole("status")).toHaveText("Loading starters…");
    await shot("catalog-loading");
    releaseCatalog?.();
    releaseCatalog = undefined;
    await expect(page.getByRole("radio")).toHaveCount(4);
    catalogState = "error";
    await page.reload();
    await expect(page.getByRole("alert")).toContainText(
      "Starters could not be loaded",
    );
    await shot("catalog-error");
    catalogState = "ready";
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("radio")).toHaveCount(4);
    await page.goto(origin);
    await expect(
      page.getByRole("heading", {
        name: "How would you like to get started?",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await shot("first-project-entry");
    expect(errors).toEqual([]);
  } finally {
    page.off("dialog", acceptUnload);
    releaseCatalog?.();
    releaseWrite?.();
  }
}
