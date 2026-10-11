import { chromium, expect } from "@playwright/test";
import { dashboardDevelopmentProfile } from "@vibeeasy/config";
import { newId } from "@vibeeasy/contracts";
import { creationCatalogFixture } from "../../apps/control-panel/src/features/project-creation/catalog-fixture.js";

// UI/browser proof only; actual session/BFF/PostgreSQL admission has independent
// deterministic integration owners. No Project/provider resources are created.
const origin = dashboardDevelopmentProfile("local").dashboardUrl;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
let writes = 0;
let durableProject: Record<string, unknown> | undefined;
try {
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/identity")
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    if (path === "/api/account")
      return route.fulfill({ json: { email: "human@example.com" } });
    if (path === "/api/project-creation")
      return route.fulfill({ json: creationCatalogFixture });
    if (path === "/api/projects" && request.method() === "POST") {
      writes++;
      const input = request.postDataJSON();
      expect(Object.keys(input).sort()).toEqual([
        "database_enabled",
        "description",
        "name",
        "template",
      ]);
      durableProject = {
        id: newId("project"),
        object: "project",
        name: input.name,
        description: input.description,
        slug: "browser-fixture",
        database_enabled: input.database_enabled,
        development_state: "not_started",
        created_at: "2026-10-09T00:00:00Z",
        updated_at: "2026-10-09T00:00:00Z",
        last_activity_at: "2026-10-09T00:00:00Z",
      };
      return route.fulfill({ status: 201, json: durableProject });
    }
    if (
      durableProject &&
      path === `/api/projects/${durableProject.id}/workspace`
    )
      return route.fulfill({ json: { workspace: { status: "cold" } } });
    if (durableProject && path === `/api/projects/${durableProject.id}`)
      return route.fulfill({ json: durableProject });
    if (path === "/api/projects")
      return route.fulfill({
        json: {
          object: "list",
          url: "/v1/projects",
          data: durableProject ? [durableProject] : [],
          has_more: false,
          next_cursor: null,
        },
      });
    throw new Error("Unexpected creation fixture request");
  });
  for (const dark of [false, true]) {
    for (const width of [1280, 375, 320]) {
      for (const starter of ["App", "Basic", "Website", "Game"]) {
        await page.setViewportSize({ width, height: 812 });
        await page.goto(`${origin}/projects/new?method=manual`);
        await page.evaluate(
          (enabled) =>
            document.documentElement.classList.toggle("dark", enabled),
          dark,
        );
        const checkReflow = async () => {
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          expect(await page.getByRole("main").count()).toBe(1);
        };
        await expect(
          page.getByRole("heading", { name: "Choose a starter" }),
        ).toBeVisible();
        await checkReflow();
        const radio = page.getByRole("radio", { name: starter, exact: true });
        await radio.focus();
        await page.keyboard.press("Space");
        await expect(radio).toBeChecked();
        await expect(radio).toBeFocused();
        const outline = await radio.evaluate((element) => {
          const style = getComputedStyle(element);
          return style.outlineStyle !== "none" && style.outlineWidth !== "0px";
        });
        expect(outline).toBe(true);
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(
          page.getByRole("heading", { name: "Name your Project" }),
        ).toBeFocused();
        await page.getByLabel("Project name").fill("x");
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(
          page.getByText("Project name must be at least 2 characters"),
        ).toBeVisible();
        await expect(page.getByLabel("Project name")).toBeFocused();
        await page.getByLabel("Project name").fill("Browser fixture 長い 🦊");
        await page
          .getByLabel("What do you want to build? (optional)")
          .fill("Transient browser idea");
        await checkReflow();
        await page.getByLabel("Project name").press("Enter");
        await expect(
          page.getByRole("heading", { name: "Capabilities and summary" }),
        ).toBeFocused();
        await checkReflow();
        const database = page.getByRole("checkbox");
        if (starter === "App") {
          await expect(database).toHaveCount(0);
          await expect(
            page.getByText("Database — included and required"),
          ).toBeVisible();
          await expect(
            page.getByText(/Public signup starts open/),
          ).toBeVisible();
        } else {
          await expect(database).not.toBeChecked();
          await database.check();
        }
        if (starter === "Game")
          await expect(
            page.getByText("Multiplayer — Coming later"),
          ).toBeVisible();
        const before = writes;
        await page.getByRole("button", { name: "Create Project" }).focus();
        await page.keyboard.press("Enter");
        await expect(
          page.getByText("Project created. Continue with your assistant."),
        ).toBeVisible();
        expect(writes).toBe(before + 1);
        expect(new URL(page.url()).pathname).toBe(
          `/projects/${durableProject?.id}`,
        );
        expect(new URL(page.url()).search).toBe("");
        expect(new URL(page.url()).search).not.toContain("idea");
        await expect(
          page.getByText("Transient browser idea", {
            exact: false,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", {
            name: "Browser fixture 長い 🦊",
            exact: true,
          }),
        ).toBeFocused();
        await expect(
          page.getByRole("link", { name: "Open Project" }),
        ).toHaveCount(0);
        await checkReflow();
        await context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await page.getByRole("button", { name: "Copy prompt" }).focus();
        await page.keyboard.press("Enter");
        await expect(
          page.getByText("Copied—paste it into your assistant."),
        ).toBeVisible();
        const copied = await page.evaluate(() =>
          navigator.clipboard.readText(),
        );
        expect(copied).toContain(JSON.stringify("Transient browser idea"));
        expect(copied).toContain(String(durableProject?.id));
        expect(copied).toContain(JSON.stringify(durableProject?.name));
        await page.reload();
        await page.evaluate(
          (enabled) =>
            document.documentElement.classList.toggle("dark", enabled),
          dark,
        );
        await expect(
          page.getByRole("button", { name: "Copy prompt" }),
        ).toBeVisible();
        await expect(page.getByText(/Transient browser idea/)).toBeVisible();
        await expect(page.getByText(/User-provided idea/)).toBeVisible();
        expect(writes).toBe(before + 1);
        await checkReflow();
        expect(
          await page.evaluate(() => ({
            local: localStorage.length,
            session: sessionStorage.length,
          })),
        ).toEqual({ local: 0, session: 0 });
      }
    }
  }
  for (const empty of [true, false]) {
    const saved = durableProject;
    if (empty) durableProject = undefined;
    await page.goto(origin);
    if (empty) {
      await expect(page).toHaveURL(`${origin}/projects/new`);
      await expect(
        page.getByRole("heading", {
          name: "How would you like to get started?",
        }),
      ).toBeVisible();
      await expect(page.getByRole("radio")).toHaveCount(0);
    } else {
      await expect(
        page.getByRole("link", { name: "New Project", exact: true }),
      ).toHaveAttribute("href", "/projects/new");
    }
    durableProject = saved;
  }
  await page.goto(`${origin}/guide`);
  await expect(
    page.getByRole("link", { name: "New Project", exact: true }),
  ).toHaveAttribute("href", "/projects/new");
  expect(await page.locator("main").innerText()).not.toMatch(
    /assistant creates|Create a new VibeEasy app/,
  );
  console.log(
    "Creation Chromium UI proof passed: four starters × desktop/375px/320px × light/dark; keyboard selection/focus, validation, summary, one exact request, description persistence, refresh, clipboard handoff, entry links and reflow. HTTP fixtures only; no backend/provider claim.",
  );
} finally {
  await context.close();
  await browser.close();
}
