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
    description: "Show my salon services 長い 🦊 and booking information.",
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
  let observedProject: typeof project & { archived_at?: string } = project;
  let projectRead: "normal" | "failed" | "denied" | "loading" = "normal";
  let releaseProjectRead = () => {};
  let projectReadWaiting = false;
  let releaseEnable = () => {};
  let enableOutcome: "pending" | "lost" | "failed" = "pending";
  let databaseWrites = 0;
  let workspace: WorkspaceState = {
    workspace: { status: "cold" },
    development_process: { status: "not_running" },
  };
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
  let historyReadFailed = false;
  let historyEmpty = false;
  let historyContinuationFailed = true;
  const earlier = Array.from({ length: 4 }, () => ({
    ...release("succeeded"),
    desired: false,
  }));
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
        "description",
        "name",
        "template",
      ]);
      observedProject = {
        ...project,
        name: input.name,
        description: input.description,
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
    if (path === `/api/projects/${projectId}`) {
      if (projectRead === "loading") {
        projectReadWaiting = true;
        await new Promise<void>((resolve) => {
          releaseProjectRead = resolve;
        });
        projectReadWaiting = false;
      }
      if (projectRead === "failed" || projectRead === "denied")
        return route.fulfill({
          status: projectRead === "denied" ? 403 : 400,
          json: {},
        });
      return route.fulfill({ json: observedProject });
    }
    if (path === `/api/projects/${projectId}/database/enable`) {
      expect(request.method()).toBe("POST");
      expect(request.postDataJSON()).toEqual({});
      databaseWrites++;
      if (enableOutcome === "failed")
        return route.fulfill({ status: 400, json: {} });
      if (enableOutcome === "lost") {
        projectRead = "failed";
        return route.abort("failed");
      }
      await new Promise<void>((resolve) => {
        releaseEnable = resolve;
      });
      observedProject = { ...observedProject, database_enabled: true };
      return route.fulfill({ json: observedProject });
    }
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
    if (path === `/api/projects/${projectId}/deployments`) {
      if (historyReadFailed) return route.fulfill({ status: 400, json: {} });
      const continued = new URL(request.url()).searchParams.get("cursor");
      if (continued && historyContinuationFailed) {
        historyContinuationFailed = false;
        return route.fulfill({ status: 400, json: {} });
      }
      return route.fulfill({
        json: {
          deployments: historyEmpty
            ? []
            : continued
              ? [current, ...earlier]
              : [next, current],
          next_cursor: historyEmpty || continued ? null : "releases-next",
          has_more: !historyEmpty && !continued,
        },
      });
    }
    if (path === `/api/projects/${projectId}/deployments/${next.id}`)
      return route.fulfill({ json: next });
    throw new Error(
      `Unexpected presentation request: ${request.method()} ${path}`,
    );
  });
  const reflow = async (primaryHeadings = 1) => {
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(
      primaryHeadings,
    );
  };
  for (const width of [1440, 800, 375, 320, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      continuationFailed = true;
      collection = "populated";
      observedProject = project;
      workspace = {
        workspace: { status: "cold" },
        development_process: { status: "not_running" },
      };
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
      const database = page.getByRole("region", {
        name: "Database",
        exact: true,
      });
      await expect(database.getByText("Off", { exact: true })).toBeVisible();
      await expect(database.getByText(/Enabling is permanent/)).toBeVisible();
      await expect(
        database.getByText(/assistant still needs to add database-backed code/),
      ).toBeVisible();
      await expect(
        database.getByText(/does not create a Live database immediately/),
      ).toBeVisible();
      await capture?.(`database-off-${width}-${dark ? "dark" : "light"}`);
      projectRead = "failed";
      await page.getByRole("button", { name: "Refresh Project" }).click();
      await expect(
        database.getByText("Last observed: Off", { exact: true }),
      ).toBeVisible();
      await expect(
        database.getByRole("button", { name: "Enable database" }),
      ).toBeDisabled();
      await reflow();
      await capture?.(`database-stale-${width}-${dark ? "dark" : "light"}`);
      projectRead = "normal";
      await page.getByRole("button", { name: "Refresh Project" }).click();
      await expect(database.getByText("Off", { exact: true })).toBeVisible();
      const beforeEnable = databaseWrites;
      enableOutcome = "failed";
      await database.getByRole("button", { name: "Enable database" }).click();
      await expect(database.getByRole("alert")).toContainText(
        "Database could not be enabled.",
      );
      await capture?.(
        `database-enable-failed-${width}-${dark ? "dark" : "light"}`,
      );
      enableOutcome = "lost";
      await database.getByRole("button", { name: "Enable database" }).click();
      await expect(
        database.getByText("Unconfirmed", { exact: true }),
      ).toBeVisible();
      await expect(
        database.getByRole("button", { name: "Enable database" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(`database-unknown-${width}-${dark ? "dark" : "light"}`);
      projectRead = "loading";
      await database
        .getByRole("button", { name: "Check database status" })
        .focus();
      await page.keyboard.press("Enter");
      await expect(
        database.getByText("Checking…", { exact: true }),
      ).toBeVisible();
      await expect(
        database.getByRole("button", { name: "Checking database…" }),
      ).toBeDisabled();
      await expect.poll(() => projectReadWaiting).toBe(true);
      await reflow();
      await capture?.(`database-checking-${width}-${dark ? "dark" : "light"}`);
      projectRead = "normal";
      releaseProjectRead();
      await expect(database.getByText(/Database is still off/)).toBeVisible();
      expect(databaseWrites).toBe(beforeEnable + 2);
      enableOutcome = "pending";
      await database.getByRole("button", { name: "Enable database" }).focus();
      await page.keyboard.press("Enter");
      await expect(
        database.getByRole("button", { name: "Enabling database…" }),
      ).toBeDisabled();
      await expect.poll(() => databaseWrites).toBe(beforeEnable + 3);
      await expect(
        database.getByText("Database capability is off for this Project."),
      ).toHaveCount(0);
      await reflow();
      await capture?.(`database-pending-${width}-${dark ? "dark" : "light"}`);
      releaseEnable();
      await expect(database.getByText("On", { exact: true })).toBeVisible();
      await expect(
        database.getByText("Database enabled.", { exact: true }),
      ).toBeFocused();
      await expect(database.getByRole("button")).toHaveCount(0);
      await capture?.(`database-on-${width}-${dark ? "dark" : "light"}`);
      observedProject = { ...project, archived_at: project.created_at };
      await page.reload();
      await expect(
        database.getByRole("button", { name: "Enable database" }),
      ).toBeDisabled();
      await expect(
        database.getByText("Archived Projects cannot enable a database."),
      ).toBeVisible();
      await reflow();
      await capture?.(`database-archived-${width}-${dark ? "dark" : "light"}`);
      observedProject = project;
      projectRead = "loading";
      await page.reload();
      await expect(
        page.getByText("Loading Project…", { exact: true }),
      ).toBeAttached();
      await expect(database).toHaveCount(0);
      await capture?.(`database-loading-${width}-${dark ? "dark" : "light"}`);
      projectRead = "failed";
      releaseProjectRead();
      await expect(page.getByRole("alert")).toContainText(
        "Projects could not be loaded",
      );
      await expect(database).toHaveCount(0);
      // The existing parent gate hides Project identity with the setting.
      await reflow(0);
      await capture?.(
        `database-read-failed-${width}-${dark ? "dark" : "light"}`,
      );
      projectRead = "denied";
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(page.getByRole("alert")).toContainText("do not have access");
      await expect(database).toHaveCount(0);
      await capture?.(`database-denied-${width}-${dark ? "dark" : "light"}`);
      projectRead = "normal";
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(database.getByText("Off", { exact: true })).toBeVisible();
      expect(databaseWrites).toBe(beforeEnable + 3);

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

      await expect(
        page.getByRole("heading", { name: "Live now" }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Latest attempt" }),
      ).toHaveCount(0);
      const production = page.getByRole("region", {
        name: "Production",
        exact: true,
      });
      const currentRegion = page.getByRole("region", {
        name: "Current production",
      });
      await expect(
        currentRegion.getByText("Live", { exact: true }),
      ).toBeVisible();
      await expect(
        production.getByRole("link", { name: next.id, exact: true }),
      ).toHaveCount(1);
      const historyTable = page.getByRole("region", {
        name: "Deployment history table",
      });
      await expect(historyTable.getByRole("columnheader")).toHaveCount(
        width < 640 ? 2 : 3,
      );
      const releaseRow = historyTable.getByRole("row").filter({
        has: page.getByRole("link", { name: next.id, exact: true }),
      });
      if (width < 640)
        await expect(
          releaseRow.getByText("Created", { exact: true }),
        ).toBeVisible();
      await capture?.(
        `deployments-current-${width}-${dark ? "dark" : "light"}`,
      );
      next = { ...next, status: "failed" };
      await page.getByRole("button", { name: "Refresh production" }).click();
      await expect(
        production.getByText(
          "This release failed. The current production release is unchanged.",
        ),
      ).toBeVisible();
      await expect(
        currentRegion.getByText("Live", { exact: true }),
      ).toBeVisible();
      await capture?.(
        `deployments-failed-attempt-${width}-${dark ? "dark" : "light"}`,
      );
      next = { ...next, status: "reconciling" };
      await page.getByRole("button", { name: "Refresh production" }).click();
      await expect(
        production.getByText(
          "The release outcome is being confirmed. Ask your assistant to inspect it.",
        ),
      ).toBeVisible();
      await capture?.(
        `deployments-reconciling-${width}-${dark ? "dark" : "light"}`,
      );
      liveReadFailed = true;
      await page.getByRole("button", { name: "Refresh production" }).click();
      await expect(
        production.getByText(
          "Showing the last observed production state. Refresh to confirm what is live now.",
        ),
      ).toBeVisible();
      await expect(
        currentRegion.getByRole("link", { name: "Open production" }),
      ).toHaveAttribute("href", liveUrl);
      await expect(page.getByText("2 deployments loaded")).toBeVisible();
      await capture?.(`deployments-stale-${width}-${dark ? "dark" : "light"}`);
      liveReadFailed = false;
      await production
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(production.getByRole("alert")).toHaveCount(0);
      historyContinuationFailed = true;
      await page.getByRole("button", { name: "Load more deployments" }).click();
      await expect(
        page.getByText(
          "Loaded releases are still shown. The next page could not be loaded.",
        ),
      ).toBeVisible();
      await expect(page.getByText("2 deployments loaded")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Load more deployments" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(
        `deployments-continuation-error-${width}-${dark ? "dark" : "light"}`,
      );
      await page
        .getByRole("button", { name: "Try loading more deployments again" })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("6 deployments loaded")).toBeVisible();
      await expect(historyTable.getByRole("row")).toHaveCount(7);
      historyReadFailed = true;
      await page.getByRole("button", { name: "Refresh history" }).click();
      await expect(
        page.getByText(
          "Showing previously loaded releases. Refresh to confirm their latest status.",
        ),
      ).toBeVisible();
      await expect(page.getByText("6 deployments loaded")).toBeVisible();
      await expect(
        currentRegion.getByText("Live", { exact: true }),
      ).toBeVisible();
      await capture?.(
        `deployments-history-stale-${width}-${dark ? "dark" : "light"}`,
      );
      historyReadFailed = false;
      await page
        .getByRole("region", { name: "Deployment history", exact: true })
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(page.getByRole("alert")).toHaveCount(0);
      published = false;
      historyEmpty = true;
      await page.reload();
      await expect(currentRegion.getByText("Not published yet")).toBeVisible();
      await expect(page.getByText("No deployments yet")).toBeVisible();
      await expect(
        production.getByRole("link", { name: "Open production" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(`deployments-empty-${width}-${dark ? "dark" : "light"}`);
      liveReadFailed = true;
      historyReadFailed = true;
      await page.reload();
      await expect(page.getByRole("alert")).toHaveCount(2);
      await expect(page.getByText("Not published yet")).toHaveCount(0);
      await expect(page.getByText("No deployments yet")).toHaveCount(0);
      await reflow();
      await capture?.(
        `deployments-read-error-${width}-${dark ? "dark" : "light"}`,
      );
      liveReadFailed = false;
      historyReadFailed = false;
      historyEmpty = false;
      published = true;
      next = { ...next, status: "running" };
      await page.reload();
      await expect(historyTable).toBeVisible();

      await page
        .getByRole("link", { name: next.id, exact: true })
        .last()
        .click();
      await expect(
        page.getByRole("heading", { name: "Release detail" }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("list", { name: "Deployment steps" })
          .getByRole("listitem"),
      ).toHaveCount(6);
      await reflow();
      await capture?.(`detail-active-${width}-${dark ? "dark" : "light"}`);

      const steps = page.getByRole("list", { name: "Deployment steps" });
      const historyReturn = page.getByRole("link", {
        name: "Back to deployment history",
      });
      for (const status of [
        "running",
        "reconciling",
        "failed",
        "cancelled",
        "succeeded",
      ] as const) {
        const stepStatuses =
          status === "succeeded"
            ? ([
                "succeeded",
                "skipped",
                "skipped",
                "succeeded",
                "succeeded",
                "succeeded",
              ] as const)
            : status === "running"
              ? ([
                  "succeeded",
                  "skipped",
                  "skipped",
                  "running",
                  "pending",
                  "pending",
                ] as const)
              : status === "reconciling"
                ? ([
                    "succeeded",
                    "skipped",
                    "skipped",
                    "succeeded",
                    "succeeded",
                    "reconciling",
                  ] as const)
                : ([
                    "succeeded",
                    "skipped",
                    "skipped",
                    "failed",
                    "pending",
                    "pending",
                  ] as const);
        next = {
          ...next,
          status,
          current: status === "succeeded",
          desired: status === "running" || status === "reconciling",
          started_at: "2026-10-09T00:01:00Z",
          finished_at: ["succeeded", "failed", "cancelled"].includes(status)
            ? "2026-10-09T00:02:00Z"
            : null,
          cancel_requested_at:
            status === "cancelled" ? "2026-10-09T00:01:30Z" : null,
          steps: deploymentStepKeys.map((key, index) => ({
            key,
            status: stepStatuses[index] ?? "pending",
            started_at: index === 0 ? "2026-10-09T00:01:00Z" : null,
            finished_at: index === 0 ? "2026-10-09T00:01:10Z" : null,
            error:
              index === 3 && status === "failed"
                ? { code: "deployment.failed", retry: "inspect_first" }
                : null,
          })),
        };
        await historyReturn.focus();
        await page
          .getByRole("button", { name: "Refresh release" })
          .evaluate((element: HTMLButtonElement) => element.click());
        const detail = page.getByRole("region", { name: "Deployment detail" });
        await expect(
          detail
            .getByText(
              status === "running"
                ? "Releasing"
                : status === "reconciling"
                  ? "Confirming outcome"
                  : status === "succeeded"
                    ? "Succeeded"
                    : status === "failed"
                      ? "Failed"
                      : "Cancelled",
              { exact: true },
            )
            .first(),
        ).toBeVisible();
        await expect(steps.getByRole("listitem")).toHaveCount(6);
        await expect(steps.getByText("Skipped", { exact: true })).toHaveCount(
          2,
        );
        await expect(
          steps
            .getByRole("listitem")
            .nth(3)
            .getByText(
              status === "running"
                ? "Running"
                : ["failed", "cancelled"].includes(status)
                  ? "Failed"
                  : "Succeeded",
              { exact: true },
            ),
        ).toBeVisible();
        await expect(historyReturn).toBeFocused();
        await expect(detail.getByText(next.id, { exact: true })).toBeVisible();
        await expect(steps.getByRole("heading")).toHaveText([
          "Build application",
          "Prepare database",
          "Apply migrations",
          "Publish application",
          "Check application health",
          "Activate production",
        ]);
        await reflow();
        await capture?.(`detail-${status}-${width}-${dark ? "dark" : "light"}`);
      }
      await page.emulateMedia({
        reducedMotion: "reduce",
        forcedColors: "active",
      });
      await historyReturn.focus();
      await expect(historyReturn).toBeFocused();
      await expect(steps.getByText("Skipped")).toHaveCount(2);
      await reflow();
      await page.emulateMedia({
        reducedMotion: "no-preference",
        forcedColors: "none",
      });
      next = { ...release("running"), id: next.id };

      await page.goto(`${origin}/projects/${projectId}`);
      await expect(
        page.getByRole("heading", { name: "Start building with your agent" }),
      ).toBeVisible();
      await expect(page.locator("iframe")).toHaveCount(0);
      await expect(
        page.getByRole("region", { name: "Development workspace" }),
      ).toBeVisible();
      await reflow();
      await capture?.(`agent-setup-${width}-${dark ? "dark" : "light"}`);
      await reviewProjectAgentSetup(page);
      const choice = page.getByRole("radio", { name: "Other (unsupported)" });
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
      await expect(
        page.getByText(
          "Your workspace is asleep. Continue with your agent when you are ready to work.",
        ),
      ).toBeVisible();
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
      await expect(
        page.getByText(
          "Your workspace is asleep. Continue with your agent when you are ready to work.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Set up your agent" }),
      ).toBeVisible();
      await reflow();
      observedProject = { ...observedProject, development_state: "started" };
      workspace = {
        workspace: { status: "ready" },
        development_process: { status: "not_running" },
      };
      await page.reload();
      await expect(page.getByText("Workspace active")).toBeVisible();
      await reflow();
      await capture?.(`working-starting-${width}-${dark ? "dark" : "light"}`);
      workspace = {
        workspace: { status: "stopped" },
        development_process: { status: "not_running" },
      };
      await page
        .getByRole("button", { name: "Refresh workspace status" })
        .click();
      await expect(page.getByText("Stopped", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Assistant handoff" }),
      ).toHaveCount(0);
      await reflow();
      await capture?.(
        `working-unavailable-${width}-${dark ? "dark" : "light"}`,
      );
      workspace = {
        workspace: { status: "cold" },
        development_process: { status: "not_running" },
      };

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

      await page.goto(`${origin}/projects/new?method=manual`);
      await expect(
        page.getByRole("heading", { name: "Choose a starter" }),
      ).toBeVisible();
      await capture?.(`creation-reference-${width}-${dark ? "dark" : "light"}`);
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
