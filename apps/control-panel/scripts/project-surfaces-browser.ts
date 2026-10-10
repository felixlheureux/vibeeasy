import { expect, type Page } from "@playwright/test";
import {
  type DeploymentResource,
  deploymentStepKeys,
  newId,
  type WorkspaceState,
} from "@vibeeasy/contracts";
import { PROJECT_CREATION_PRESENTATION } from "../../platform/src/projects/creation-catalog.js";
import { creationCatalogFixture } from "../src/features/project-creation/catalog-fixture.js";
import { reviewProjectAgentSetup } from "./project-agent-setup-browser.js";

/** Compiled presentation only: synthetic public DTOs, no provider resources. */
export async function reviewProjectSurfaces(
  page: Page,
  origin: string,
  capture?: (name: string) => Promise<void>,
) {
  const projectId = newId("project");
  const project = {
    id: projectId,
    object: "project",
    name: "Long readable Project 長い 🦊 ".repeat(6),
    slug: "synthetic-project",
    development_state: "not_started" as "not_started" | "started" | "unknown",
    database_enabled: false,
    created_at: "2026-10-09T00:00:00Z",
    updated_at: "2026-10-09T00:00:00Z",
    last_activity_at: "2026-10-09T00:00:00Z",
  };
  const collectionProjects = [
    {
      ...project,
      id: newId("project"),
      name: "Reading journal",
      slug: "reading-journal",
    },
    project,
    ...Array.from({ length: 10 }, (_, index) => ({
      ...project,
      id: newId("project"),
      name: `Project ${index + 3}`,
      slug: `project-${index + 3}`,
      ...(index % 3 === 0 ? { archived_at: project.created_at } : {}),
    })),
  ];
  let continuationFailed = true;
  let observedProject = project;
  let workspace: WorkspaceState = { workspace: { status: "cold" } };
  const release = (
    status: DeploymentResource["status"],
    current = false,
  ): DeploymentResource => ({
    id: newId("deployment"),
    object: "deployment",
    project_id: projectId,
    status,
    current,
    desired: !current,
    created_at: "2026-10-09T00:00:00Z",
    started_at: null,
    finished_at: null,
    cancel_requested_at: null,
    error: null,
    steps: deploymentStepKeys.map((key) => ({
      key,
      status: current ? "succeeded" : "pending",
      started_at: null,
      finished_at: null,
      error: null,
    })),
  });
  const current = release("succeeded", true);
  let next = release("running");
  const liveUrl = "https://synthetic-project.example.com";
  let collection: "populated" | "empty" | "failed" = "populated";
  let published = true;
  let liveReadFailed = false;
  let writes = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/identity")
      return route.fulfill({
        json: { authenticated: true, accountScope: "a".repeat(64) },
      });
    if (path === "/api/project-creation")
      return route.fulfill({
        json: {
          templates: creationCatalogFixture.templates.map((entry) => ({
            ...entry,
            ...PROJECT_CREATION_PRESENTATION[entry.key],
          })),
        },
      });
    if (path === "/api/projects" && request.method() === "POST") {
      writes++;
      const input = request.postDataJSON();
      expect(Object.keys(input).sort()).toEqual([
        "database_enabled",
        "name",
        "template",
      ]);
      observedProject = {
        ...project,
        name: input.name,
        development_state: "not_started",
        database_enabled: input.database_enabled,
      };
      return route.fulfill({ status: 201, json: observedProject });
    }
    if (path === "/api/projects") {
      if (collection === "failed")
        return route.fulfill({ status: 503, json: {} });
      const continued = new URL(request.url()).searchParams.has("cursor");
      if (continued && continuationFailed) {
        continuationFailed = false;
        return route.fulfill({ status: 400, json: {} });
      }
      return route.fulfill({
        json: {
          object: "list",
          url: "/v1/projects",
          data:
            collection === "empty"
              ? []
              : continued
                ? collectionProjects.slice(8)
                : collectionProjects.slice(0, 8),
          has_more: collection !== "empty" && !continued,
          next_cursor:
            collection !== "empty" && !continued ? "collection-next" : null,
        },
      });
    }
    if (path === `/api/projects/${projectId}`)
      return route.fulfill({ json: observedProject });
    if (path === `/api/projects/${projectId}/workspace`)
      return route.fulfill({ json: workspace });
    if (path === `/api/projects/${projectId}/production`) {
      if (liveReadFailed) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({
        json: {
          object: "production",
          project_id: projectId,
          production_url: published ? liveUrl : null,
          current: published ? current : null,
          desired: next,
          latest: next,
        },
      });
    }
    if (path === `/api/projects/${projectId}/deployments`)
      return route.fulfill({
        json: {
          deployments: [next, current],
          next_cursor: null,
          has_more: false,
        },
      });
    if (path === `/api/projects/${projectId}/deployments/${next.id}`)
      return route.fulfill({ json: next });
    throw new Error(
      `Unexpected presentation request: ${request.method()} ${path}`,
    );
  });
  const reflow = async () => {
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  };
  for (const width of [1440, 800, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      continuationFailed = true;
      collection = "populated";
      observedProject = project;
      workspace = { workspace: { status: "cold" } };
      await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
      await page.goto(origin);
      await expect(
        page.getByRole("heading", { name: "Your Projects" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: project.name, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "New Project", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(project.slug, { exact: true })).toBeVisible();
      const table = page.getByRole("region", {
        name: "Projects table",
        exact: true,
      });
      await table.focus();
      await expect(table).toBeFocused();
      await expect(table.getByRole("columnheader")).toHaveCount(
        width >= 768 ? 4 : 2,
      );
      if (width < 768) {
        const row = page.getByRole("row").filter({
          has: page.getByRole("link", { name: project.name, exact: true }),
        });
        await expect(
          row.getByText("Last activity", { exact: true }),
        ).toBeVisible();
        await expect(row.getByText("Created", { exact: true })).toBeVisible();
      }
      if (
        await table.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        )
      ) {
        await page.keyboard.press("ArrowRight");
        await expect
          .poll(() => table.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0);
        await table.evaluate((element) => {
          element.scrollLeft = 0;
        });
      }
      const name = page.getByRole("link", { name: project.name, exact: true });
      await expect(name).toHaveCSS("text-overflow", "clip");
      await expect(page.getByText("8 Projects loaded")).toBeVisible();
      await reflow();
      await capture?.(`collection-${width}-${dark ? "dark" : "light"}`);
      await page.getByRole("button", { name: "Load more Projects" }).click();
      await expect(page.getByRole("alert")).toContainText(
        "Projects could not be loaded",
      );
      await expect(name).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Try again", exact: true }),
      ).toHaveCount(0);
      await capture?.(`continuation-error-${width}-${dark ? "dark" : "light"}`);
      await page.getByRole("button", { name: "Retry loading more" }).click();
      await expect(page.getByText("12 Projects loaded")).toBeVisible();
      await expect(page.getByRole("table").getByRole("row")).toHaveCount(13);
      await reflow();
      collection = "empty";
      await page.goto(`${origin}/?q=missing`);
      await expect(
        page.getByRole("heading", { name: "No Projects match “missing”" }),
      ).toBeVisible();
      await capture?.(`search-empty-${width}-${dark ? "dark" : "light"}`);
      collection = "populated";
      await page.getByRole("button", { name: "Clear Project search" }).click();
      await expect(name).toBeVisible();
      expect(new URL(page.url()).searchParams.get("q")).toBe("");
      collection = "empty";
      await page.goto(`${origin}/?archived=false`);
      await expect(
        page.getByRole("heading", { name: "No active Projects" }),
      ).toBeVisible();
      await capture?.(`active-empty-${width}-${dark ? "dark" : "light"}`);
      collection = "populated";
      await page
        .getByRole("button", { name: "Include archived Projects" })
        .click();
      await expect(name).toBeVisible();
      collection = "failed";
      await page.goto(`${origin}/?q=unavailable`);
      await expect(page.getByRole("alert")).toContainText(
        "Projects could not be loaded",
      );
      await reflow();
      await capture?.(`read-error-${width}-${dark ? "dark" : "light"}`);
      collection = "populated";

      await page.goto(`${origin}/projects/${projectId}/settings`);
      await expect(
        page.getByRole("heading", { name: "Database", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Enable database", exact: true }),
      ).toBeEnabled();
      await reflow();

      await page.goto(`${origin}/projects/${projectId}/deployments`);
      await expect(
        page.getByRole("heading", { name: "Deployment history" }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Deployment history table" }),
      ).toBeVisible();
      await page
        .getByRole("region", { name: "Deployment history table" })
        .focus();
      await expect(
        page.getByRole("region", { name: "Deployment history table" }),
      ).toBeFocused();
      await expect(
        page.getByRole("link", { name: "Open production" }),
      ).toHaveAttribute("href", liveUrl);
      await reflow();

      await page
        .getByRole("link", { name: next.id, exact: true })
        .last()
        .click();
      await expect(
        page.getByRole("heading", { name: "Deployment detail" }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("list", { name: "Deployment steps" })
          .getByRole("listitem"),
      ).toHaveCount(6);
      await reflow();

      await page.goto(`${origin}/projects/${projectId}`);
      await expect(
        page.getByRole("heading", { name: "Start building with your agent" }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Working app canvas" }),
      ).toBeHidden();
      await reflow();
      await reviewProjectAgentSetup(page);
      const choice = page.getByRole("radio", { name: "Other" });
      await choice.focus();
      observedProject = { ...observedProject, development_state: "started" };
      await page
        .getByRole("button", { name: "Refresh Project", exact: true })
        .evaluate((element: HTMLButtonElement) => element.click());
      await expect(
        page.getByText(
          "Development has started. You can finish using these instructions.",
        ),
      ).toBeVisible();
      await expect(choice).toBeFocused();
      await expect(choice).toBeChecked();
      await page.getByRole("button", { name: "Hide agent setup" }).click();
      await expect(page.getByText("Your app is resting")).toBeVisible();
      await capture?.(`working-resting-${width}-${dark ? "dark" : "light"}`);
      await page.reload();
      await expect(
        page.getByRole("region", { name: "Assistant handoff" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", {
          name: "Continue in your agent",
          exact: true,
        }),
      ).toBeVisible();
      observedProject = { ...observedProject, development_state: "unknown" };
      await page.reload();
      await expect(page.getByText("Your app is resting")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Set up your agent" }),
      ).toBeVisible();
      await reflow();
      observedProject = { ...observedProject, development_state: "started" };
      workspace = { workspace: { status: "ready" } };
      await page.reload();
      await expect(page.getByText("Starting your app…")).toBeVisible();
      await reflow();
      await capture?.(`working-starting-${width}-${dark ? "dark" : "light"}`);
      workspace = {
        workspace: { status: "ready" },
        development_process: { status: "running" },
        preview: { status: "unavailable", reason: "application_unavailable" },
      };
      await page
        .getByRole("button", { name: "Refresh working app status" })
        .click();
      await expect(
        page.getByText("The working app could not be reached."),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Assistant handoff" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(
        `working-unavailable-${width}-${dark ? "dark" : "light"}`,
      );
      workspace = { workspace: { status: "cold" } };

      await page.getByRole("link", { name: "Live · Public" }).click();
      await expect(
        page.getByRole("link", { name: "Open live app" }),
      ).toHaveAttribute("href", liveUrl);
      await expect(
        page.getByText(
          "Your live app stays available while the next version is being prepared.",
        ),
      ).toBeVisible();
      await reflow();

      await capture?.(`live-current-${width}-${dark ? "dark" : "light"}`);
      next = { ...next, status: "failed" };
      await page.reload();
      await expect(
        page.getByText("The update failed. Your live app is unchanged."),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Open live app" }),
      ).toHaveAttribute("href", liveUrl);
      await reflow();
      await capture?.(`live-next-failed-${width}-${dark ? "dark" : "light"}`);
      published = false;
      next = { ...next, status: "running" };
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Not published yet" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Open live app" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Copy live link" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(`live-unpublished-${width}-${dark ? "dark" : "light"}`);
      liveReadFailed = true;
      await page.reload();
      await expect(page.getByRole("alert")).toContainText(
        "Live app could not be loaded",
      );
      await expect(
        page.getByText("Not published yet", { exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Open live app" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(`live-unknown-${width}-${dark ? "dark" : "light"}`);
      liveReadFailed = false;
      published = true;

      await page.goto(`${origin}/projects/new`);
      await expect(
        page.getByRole("heading", { name: "Choose a starter" }),
      ).toBeVisible();
      await reflow();
      await page.getByRole("radio", { name: "Basic", exact: true }).check();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Name your Project" }),
      ).toBeFocused();
      const before = writes;
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByLabel("Project name", { exact: true }),
      ).toBeFocused();
      expect(writes).toBe(before);
      await page
        .getByLabel("Project name", { exact: true })
        .fill("Synthetic creation");
      await page
        .getByLabel("What do you want to build? (optional)")
        .fill("Transient idea");
      await page.setViewportSize({
        width: width < 768 ? 1440 : 375,
        height: 900,
      });
      await page.emulateMedia({ colorScheme: dark ? "light" : "dark" });
      await expect(
        page.getByLabel("Project name", { exact: true }),
      ).toHaveValue("Synthetic creation");
      await expect(
        page.getByLabel("What do you want to build? (optional)"),
      ).toHaveValue("Transient idea");
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Capabilities and summary" }),
      ).toBeFocused();
      await reflow();
      await page
        .getByRole("button", { name: "Create Project", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: "Synthetic creation", exact: true }),
      ).toBeFocused();
      await expect(
        page.getByText("Project created. Continue with your assistant."),
      ).toBeVisible();
      await expect(page).toHaveURL(`${origin}/projects/${projectId}`);
      expect(writes).toBe(before + 1);
      await reflow();
    }
  }
  next = { ...next, status: "failed" };
  await page.goto(`${origin}/projects/${projectId}?app=live`);
  await expect(
    page.getByText("The update failed. Your live app is unchanged."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open live app" }),
  ).toHaveAttribute("href", liveUrl);
  collection = "empty";
  await page.goto(`${origin}/?q=missing`);
  await expect(
    page.getByRole("heading", { name: "No Projects match “missing”" }),
  ).toBeVisible();
  await reflow();
  await page.goto(`${origin}/?archived=false`);
  await expect(
    page.getByRole("heading", { name: "No active Projects" }),
  ).toBeVisible();
  collection = "failed";
  await page.goto(origin);
  await expect(page.getByRole("alert")).toContainText(
    "Projects could not be loaded",
  );
  await expect(
    page.getByRole("heading", { name: "No active Projects" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
}
