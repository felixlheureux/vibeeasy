import { randomUUID } from "node:crypto";
import { chromium, expect, type Page } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { dashboardQueryPolicy } from "@vibeeasy/config/browser";
import {
  deploymentStepKeys,
  formatDeploymentId,
  formatProjectId,
  newUuidV7,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { createDb, resolveUserWorkspace, schema } from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { promptRecipes } from "../../apps/control-panel/src/features/getting-started/guides.js";
import { reviewDashboardAppearance } from "../cloud/dashboard-appearance.ts";
import { PostgresFixture } from "../cloud/providers/postgres.ts";
import { reviewAccountSecurity } from "./account-security.js";
import { reviewDashboardUx } from "./dashboard-ux-acceptance.js";
import { reviewFirstProjectExperience } from "./first-project-experience.js";
import { reviewProjectDatabaseSettings } from "./project-database-settings.js";
import { reviewProjectDestination } from "./project-destination.js";
import { reviewSourceDownload } from "./source-download.js";
import { reviewWorkingAppEmbedding } from "./working-app-embedding.js";
import { reviewWorkingAppHmr } from "./working-app-hmr.js";

const accountGuideOnly = process.argv.includes("--account-guide");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/vibeeasy-postgres")
  throw new Error(
    "Local dashboard smoke requires DATABASE_URL for vibeeasy-postgres",
  );
const authUrl = getEnvironmentConfig("local").authUrl;
const platformUrl = getEnvironmentConfig("local").platformUrl;
const dashboardUrl = dashboardDevelopmentProfile("local").dashboardUrl;
const email = `local-${randomUUID()}@example.invalid`;
const secondEmail = `local-${randomUUID()}@example.invalid`;
const password = `local-${randomUUID()}-${randomUUID()}`;
const postgres = new PostgresFixture({
  databaseUrl,
  destructiveTestsAllowed: true,
});
const db = createDb({ HYPERDRIVE: { connectionString: databaseUrl } });
const ownedProjectIds: string[] = [];
const browser = await chromium.launch({ headless: true });

// Reuses the complete real-local shell proof for focused failure diagnosis.
async function reviewShellNavigation(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('[data-slot="sidebar"]')).toHaveCount(0);
  const globalNav = page.getByRole("navigation", {
    name: "Global navigation",
  });
  await expect(
    globalNav.getByRole("link", { name: "Projects", exact: true }),
  ).toBeVisible();
  await expect(globalNav.getByRole("link", { name: "Guide" })).toBeVisible();
  await expect(
    globalNav.getByRole("link", { name: "Projects", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.screenshot({
    path: "/tmp/vibeeasy-265-projects-desktop-light.png",
    fullPage: true,
  });
  const mainHandle = await page.getByRole("main").elementHandle();
  await globalNav.getByRole("link", { name: "Projects", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(globalNav.getByRole("link", { name: "Guide" })).toBeFocused();
  // The compact rail uses an opaque outline rather than the old topbar shadow.
  await expect(globalNav.getByRole("link", { name: "Guide" })).toHaveCSS(
    "outline-style",
    "solid",
  );
  await expect(globalNav.getByRole("link", { name: "Guide" })).toHaveCSS(
    "outline-width",
    "2px",
  );
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Guide" })).toBeVisible();
  await expect(globalNav.getByRole("link", { name: "Guide" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator("#main")).toBeFocused();
  await chooseAppearance(page, true);
  await page.screenshot({
    path: "/tmp/vibeeasy-265-guide-desktop-dark.png",
    fullPage: true,
  });
  await chooseAppearance(page, false);
  await page
    .locator("summary", { hasText: "Connect your AI assistant" })
    .click();
  await page.getByRole("radio", { name: "Claude", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Connection URL", { exact: true })).toBeVisible();
  await expect(
    page.getByText("http://localhost:8787/mcp", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View Projects" }).click();
  await expect(
    page.getByRole("heading", { name: "How would you like to get started?" }),
  ).toBeVisible();
  if (!(await mainHandle?.evaluate((element) => element.isConnected)))
    throw new Error("Private shell remounted across navigation");
  const canvas = await page.locator("#main").boundingBox();
  if (!canvas || canvas.width < 1200)
    throw new Error("Main content did not reclaim sidebar width");
  await page.getByRole("button", { name: "Account", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Account", exact: true }),
  ).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCSS(
    "opacity",
    "1",
  );
  await page.screenshot({
    path: "/tmp/vibeeasy-265-mobile-navigation.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Guide" }).click();
  await expect(page.getByRole("heading", { name: "Guide" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
  await expect(page.locator("#main")).toBeFocused();
  await page
    .locator("summary", { hasText: "Connect your AI assistant" })
    .click();
  await page.getByRole("radio", { name: "Claude", exact: true }).check();
  await expect(
    page.getByText(/Free accounts have a one-connector limit/),
  ).toBeVisible();
  if (
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
  )
    throw new Error("Onboarding overflowed the narrow viewport");
  await page.getByRole("link", { name: "View Projects" }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
}

// Guide setup uses the real dashboard; 640px represents 200%
// reflow of a 1280px viewport, and 320px represents 400% reflow.
async function reviewOnboarding(page: Page) {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 812 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(viewport);
    for (const name of ["ChatGPT", "Claude", "Other (unsupported)"]) {
      const choice = page.getByRole("radio", { name, exact: true });
      await choice.focus();
      await page.keyboard.press("Space");
      await expect(choice).toBeChecked();
      await expect(choice).toBeFocused();
      await expect(choice.locator("..")).toHaveCSS("outline-style", "solid");
      await expect(choice.locator("..")).toHaveCSS("outline-width", "2px");
      await expect(
        page.getByRole("heading", { name: `Set up ${name}` }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: /^Open / })).toHaveCount(
        name === "Other (unsupported)" ? 0 : 1,
      );
      const disclosure = page.locator("summary", {
        hasText: "Advanced details and official setup guide",
      });
      await disclosure.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("link", { name: `Official ${name} guide` }),
      ).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("link", { name: `Official ${name} guide` }),
      ).toBeHidden();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole("link", { name: "View Projects" }).focus();
    await expect(
      page.getByRole("link", { name: "View Projects" }),
    ).toBeFocused();
    // Synthetic long-value stress only: restore the actual configured URL
    // before clipboard/navigation acceptance continues.
    const connectionValue = page.getByText("http://localhost:8787/mcp", {
      exact: true,
    });
    const longUrl = `https://example.invalid/${"long-connection-path".repeat(40)}/mcp`;
    try {
      await connectionValue.evaluate((element, value) => {
        element.textContent = value;
      }, longUrl);
      const stressedValue = page.getByText(longUrl, { exact: true });
      expect(
        await stressedValue.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    } finally {
      await page.getByText(longUrl, { exact: true }).evaluate((element) => {
        element.textContent = "http://localhost:8787/mcp";
      });
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

async function reviewGuide(page: Page) {
  await expect(page).toHaveURL(`${dashboardUrl}/guide`);
  await expect(
    page.getByRole("button", { name: "Copy connection URL" }),
  ).toBeHidden();
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 812 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(viewport);
    for (const recipe of promptRecipes) {
      const summary = page
        .locator("summary")
        .filter({ has: page.getByText(recipe.title, { exact: true }) });
      await summary.focus();
      await page.keyboard.press("Enter");
      const copy = page.getByRole("button", {
        name: `Copy prompt: ${recipe.title}`,
      });
      await copy.focus();
      await page.keyboard.press("Enter");
      await expect(copy).toHaveText("Copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        recipe.prompt,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await summary.focus();
      await page.keyboard.press("Enter");
    }
    for (const title of [
      "I cannot find my Project",
      "My Working app is resting",
      "My app did not update",
      "I changed chats or computers",
    ]) {
      const summary = page.locator("summary", { hasText: title });
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(summary.locator("..").locator("p")).toBeVisible();
      await page.keyboard.press("Enter");
    }
    await page.screenshot({
      path: `/tmp/task266-guide-${viewport.width}.png`,
      fullPage: true,
    });
  }
  const setup = page.locator("summary", {
    hasText: "Connect your AI assistant",
  });
  await setup.focus();
  await page.keyboard.press("Enter");
  await reviewOnboarding(page);
}

async function reviewSettingsContrast(page: Page) {
  // Measure the resting selected row, after route/theme transitions, without hover styling.
  await page.mouse.move(1, 1);
  const secondary = await page.evaluate(() => ({
    background: getComputedStyle(document.documentElement)
      .getPropertyValue("--secondary")
      .trim(),
    foreground: getComputedStyle(document.documentElement)
      .getPropertyValue("--secondary-foreground")
      .trim(),
  }));
  const selected = page
    .getByRole("navigation", { name: "Account settings" })
    .locator('a[aria-current="page"]');
  await expect(selected).toHaveCSS("background-color", secondary.background);
  await expect(selected).toHaveCSS("color", secondary.foreground);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context)
            throw new Error("Missing settings color measurement canvas");
          const elements = document.querySelectorAll(
            'nav[aria-label="Account settings"] a, nav[aria-label="Global navigation"] a, #main section h2, #main section p, #main fieldset h2, #main fieldset p, #main fieldset label',
          );
          return Math.min(
            ...Array.from(elements).map((element) => {
              let ancestor: Element | null = element;
              while (
                ancestor &&
                getComputedStyle(ancestor).backgroundColor ===
                  "rgba(0, 0, 0, 0)"
              )
                ancestor = ancestor.parentElement;
              const [background = 0, text = 0] = [
                ancestor ? getComputedStyle(ancestor).backgroundColor : "white",
                getComputedStyle(element).color,
              ].map((color) => {
                context.clearRect(0, 0, 1, 1);
                context.fillStyle = color;
                context.fillRect(0, 0, 1, 1);
                const linear = Array.from(context.getImageData(0, 0, 1, 1).data)
                  .slice(0, 3)
                  .map((value) => {
                    const srgb = value / 255;
                    return srgb <= 0.04045
                      ? srgb / 12.92
                      : ((srgb + 0.055) / 1.055) ** 2.4;
                  });
                return (
                  (linear[0] ?? 0) * 0.2126 +
                  (linear[1] ?? 0) * 0.7152 +
                  (linear[2] ?? 0) * 0.0722
                );
              });
              return (
                (Math.max(text, background) + 0.05) /
                (Math.min(text, background) + 0.05)
              );
            }),
          );
        }),
      { message: "Account/Appearance text contrast settles at WCAG AA" },
    )
    .toBeGreaterThanOrEqual(4.5);
}

async function reviewAccount(page: Page, expectedEmail: string) {
  const original = page.url();
  const response = await page.request.get(
    new URL("/api/account", dashboardUrl).toString(),
  );
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toEqual({ email: expectedEmail });
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(
    page.getByRole("menuitem", { name: "Security", exact: true }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "Account", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${dashboardUrl}/account`);
  await expect(page.locator("#main")).toBeFocused();
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 812 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.getByText(expectedEmail, { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    const emailBox = await page
      .getByText(expectedEmail, { exact: true })
      .boundingBox();
    expect(emailBox && emailBox.width <= 672).toBeTruthy();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const appearance = page
      .getByRole("navigation", { name: "Account settings" })
      .getByRole("link", { name: "Appearance" });
    await appearance.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${dashboardUrl}/account/appearance`);
    await expect(page.locator("#main")).toBeFocused();
    const dark = page.getByRole("radio", { name: "Dark", exact: true });
    await dark.focus();
    await page.keyboard.press("Space");
    await expect(dark).toBeChecked();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(dark).toBeFocused();
    await expect(
      page
        .getByRole("navigation", { name: "Account settings" })
        .getByRole("link", { name: "Appearance" }),
    ).toHaveAttribute("aria-current", "page");
    await reviewSettingsContrast(page);
    await page.screenshot({
      path: `/tmp/task267-appearance-${viewport.width}.png`,
      fullPage: true,
    });
    await page.getByRole("radio", { name: "System", exact: true }).check();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page
      .getByRole("navigation", { name: "Account settings" })
      .getByRole("link", { name: "Account", exact: true })
      .click();
    await expect(page.getByText(expectedEmail, { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Account settings" })
        .getByRole("link", { name: "Account", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await reviewSettingsContrast(page);
    await page.screenshot({
      path: `/tmp/task267-account-${viewport.width}.png`,
      fullPage: true,
    });
  }
  expect(
    await page.evaluate(
      (email) =>
        [...Object.values(localStorage), ...Object.values(sessionStorage)].some(
          (value) => value.includes(email),
        ),
      expectedEmail,
    ),
  ).toBe(false);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page).toHaveURL(original);
}

async function chooseAppearance(page: Page, dark: boolean) {
  const original = page.url();
  const title = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Appearance", exact: true }).click();
  const choice = page.getByRole("radio", {
    name: dark ? "Dark" : "Light",
    exact: true,
  });
  await choice.check();
  await expect(choice).toBeChecked();
  if (dark) await expect(page.locator("html")).toHaveClass(/dark/);
  else await expect(page.locator("html")).not.toHaveClass(/dark/);
  if (original !== page.url()) {
    await page.goBack();
    await expect(page).toHaveURL(original);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /^Create (your first|a) Project$/.test(title)
        ? /^Create (your first|a) Project$/
        : title,
    );
  }
}

// Objective workspace presentation proof over actual BFF/Platform/PostgreSQL reads.
async function reviewWorkspaceLayout(
  page: Page,
  section: "Overview" | "Deployments",
  dark = false,
) {
  const navigation = page.getByRole("navigation", { name: "Project sections" });
  const selected = navigation.getByRole("link", { name: section, exact: true });
  await expect(selected).toHaveAttribute("aria-current", "page");
  expect(
    await selected.evaluate((element) => {
      const style = getComputedStyle(element);
      return (
        style.borderBottomWidth !== "0px" &&
        style.borderBottomColor !== "rgba(0, 0, 0, 0)"
      );
    }),
  ).toBe(true);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const identity = page.getByRole("heading", { level: 1 });
  expect(
    await identity.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
  ).toBe(dark);
  if (dark) await reviewStatusTheme(page);
  await expect(navigation.getByRole("link")).toHaveCount(3);
  await expect(
    navigation.getByRole("link", { name: "Settings", exact: true }),
  ).toHaveCount(1);
}

// PostgreSQL metadata fixtures prove real authenticated deployment reads and routing.
// They create no backups, build compute, Workflow or production provider resources.
async function reviewDeployments(page: Page, projectId: string) {
  const publicId = formatProjectId(projectId);
  const returnUrl = page.url();
  const returnViewport = page.viewportSize();
  const originalProject = await db.query.projects.findFirst({
    where: eq(schema.projects.id, projectId),
  });
  if (!originalProject) throw new Error("Missing owned Project");
  const sourceId = newUuidV7(),
    snapshotId = newUuidV7();
  const ids = Array.from({ length: 21 }, () => newUuidV7());
  const checkpointIds = ids.map(() => newUuidV7());
  const currentId = ids[0],
    desiredId = ids.at(-1);
  if (!currentId || !desiredId) throw new Error("Missing release fixture");
  const now = Date.now();
  try {
    await db.insert(schema.developmentSourceBackups).values({
      id: sourceId,
      projectId,
      providerBackupId: newUuidV7(),
      dir: "/workspace/project",
      sizeBytes: 1,
      sha256: "a".repeat(64),
      format: "tar+zstd/1",
      gitCommitSha: "b".repeat(40),
    });
    await db.insert(schema.developmentDbSnapshots).values({
      id: snapshotId,
      projectId,
      objectKey: `read-fixture/${snapshotId}`,
      sha256: "c".repeat(64),
      sizeBytes: 1,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    const checkpoints = ids.map((_, index) => ({
      id: checkpointIds[index] ?? "",
      projectId,
      sourceBackupId: sourceId,
      snapshotId,
      sequence: index + 2,
      reason: "manual" as const,
      status: "ready" as const,
      readyAt: new Date(),
    }));
    await db.insert(schema.developmentCheckpoints).values(checkpoints);
    await db.insert(schema.deployments).values(
      ids.map((id, index) => ({
        id,
        projectId,
        sourceCheckpointId: checkpoints[index]?.id ?? "",
        status:
          index === 0
            ? ("succeeded" as const)
            : index === 20
              ? ("failed" as const)
              : ("superseded" as const),
        createdAt: new Date(now + index * 1000),
        errorCode: "private-provider-diagnostic",
      })),
    );
    await db.insert(schema.deploymentSteps).values(
      ids.flatMap((deploymentId) =>
        deploymentStepKeys.map((key) => ({
          deploymentId,
          key,
          status:
            deploymentId === currentId
              ? ("succeeded" as const)
              : key === "build"
                ? ("failed" as const)
                : ("pending" as const),
        })),
      ),
    );
    await db
      .update(schema.projects)
      .set({
        activeDeploymentId: currentId,
        desiredDeploymentId: desiredId,
        name: "長い名前🚀".repeat(15),
      })
      .where(eq(schema.projects.id, projectId));
    for (const viewport of [
      { width: 1440, height: 900, dark: false },
      { width: 1280, height: 720, dark: true },
      { width: 1280, height: 720, dark: false },
      { width: 375, height: 812, dark: false },
      { width: 640, height: 360, dark: false },
      { width: 320, height: 812, dark: false },
      { width: 375, height: 812, dark: true },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(new URL(`/projects/${publicId}`, dashboardUrl).href);
      await chooseAppearance(page, viewport.dark);
      await expect(
        page.getByRole("link", { name: "Working · Private" }),
      ).toHaveAttribute("aria-current", "page");
      await page.getByRole("link", { name: "Live · Public" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(
        new URL(`/projects/${publicId}?app=live`, dashboardUrl).href,
      );
      await page.reload();
      await expect(
        page.getByRole("link", { name: "Live · Public" }),
      ).toHaveAttribute("aria-current", "page");
      const current = page.getByRole("region", {
        name: "Live",
        exact: true,
      });
      await expect(current.getByText("Public", { exact: true })).toBeVisible();
      const liveLink = current.getByRole("link", { name: "Open live app" });
      const liveUrl = await liveLink.getAttribute("href");
      if (!liveUrl) throw new Error("Missing confirmed Live URL");
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await current.getByRole("button", { name: "Copy live link" }).click();
      await expect(
        current.getByText("Live link copied. Ready to share."),
      ).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        liveUrl,
      );
      await expect(
        current.getByRole("link", { name: "Open live app" }),
      ).toHaveAttribute("rel", "noopener noreferrer");
      const desired = page.getByRole("complementary", {
        name: "App update",
        exact: true,
      });
      await expect(
        desired.getByText("Update failed", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Refresh live app", exact: true }),
      ).toBeEnabled();
      expect(await current.innerText()).not.toMatch(
        /Preview|Development|Production|Checkpoint|HMR/,
      );
      await page.goBack();
      await expect(
        page.getByRole("link", { name: "Working · Private" }),
      ).toHaveAttribute("aria-current", "page");
      await page.goForward();
      await expect(
        page.getByRole("link", { name: "Live · Public" }),
      ).toHaveAttribute("aria-current", "page");
      await reviewWorkspaceLayout(page, "Overview", viewport.dark);
      await page.screenshot({
        path: `/tmp/vibeeasy-262-live-${viewport.width}-${viewport.dark ? "dark" : "light"}.png`,
        fullPage: true,
      });
      await db
        .update(schema.deployments)
        .set({ status: "building" })
        .where(eq(schema.deployments.id, desiredId));
      await page
        .getByRole("button", { name: "Refresh live app", exact: true })
        .click();
      await expect(
        desired.getByText("Updating", { exact: true }),
      ).toBeVisible();
      await expect(current.getByText("Public", { exact: true })).toBeVisible();
      await db
        .update(schema.deployments)
        .set({ status: "failed" })
        .where(eq(schema.deployments.id, desiredId));
      await page
        .getByRole("button", { name: "Refresh live app", exact: true })
        .click();
      await expect(
        desired.getByText("Update failed", { exact: true }),
      ).toBeVisible();
      await db
        .update(schema.deployments)
        .set({ status: "reconciling" })
        .where(eq(schema.deployments.id, desiredId));
      await page
        .getByRole("button", { name: "Refresh live app", exact: true })
        .click();
      await expect(
        desired.getByText("Updating", { exact: true }),
      ).toBeVisible();
      await expect(current.getByText("Public", { exact: true })).toBeVisible();
      await db
        .update(schema.deployments)
        .set({ status: "failed" })
        .where(eq(schema.deployments.id, desiredId));
      await page
        .getByRole("link", { name: "Deployments", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(
        new URL(`/projects/${publicId}/deployments`, dashboardUrl).href,
      );
      const table = page.getByRole("table", {
        name: "Deployments ordered newest first",
      });
      await expect(table.getByRole("row")).toHaveCount(21);
      await reviewWorkspaceLayout(page, "Deployments", viewport.dark);
      await expect(page.locator("#main")).toBeFocused();
      await expect(table.getByRole("columnheader")).toHaveText(
        viewport.width < 640
          ? ["Deployment", "Status"]
          : ["Deployment", "Status", "Created"],
      );
      if (viewport.width < 640)
        await expect(
          table.locator("tbody").getByText("Created", { exact: true }),
        ).toHaveCount(20);
      const tableRegion = page.getByRole("region", {
        name: "Deployment history table",
        exact: true,
      });
      await tableRegion.focus();
      await expect(tableRegion).toBeFocused();
      // Identity, status and date fit together; the table retains its scroll fallback.
      expect(
        await table.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      await page
        .getByRole("button", { name: "Load more deployments", exact: true })
        .click();
      await expect(table.getByRole("row")).toHaveCount(22);
      await expect(
        page.getByText("21 deployments loaded", { exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: `/tmp/vibeeasy-257-history-${viewport.width}-${viewport.dark ? "dark" : "light"}.png`,
        fullPage: true,
      });
      await table
        .getByRole("link", { name: formatDeploymentId(desiredId) })
        .click();
      const steps = page.getByRole("list", { name: "Deployment steps" });
      await expect(steps.getByRole("heading")).toHaveText([
        "Build application",
        "Prepare database",
        "Apply migrations",
        "Publish application",
        "Check application health",
        "Activate production",
      ]);
      await reviewWorkspaceLayout(page, "Deployments", viewport.dark);
      await expect(page.locator("#main")).toBeFocused();
      await page.reload();
      await expect(steps).toBeVisible();
      await reviewWorkspaceLayout(page, "Deployments", viewport.dark);
      await page.screenshot({
        path: `/tmp/vibeeasy-257-detail-${viewport.width}-${viewport.dark ? "dark" : "light"}.png`,
        fullPage: true,
      });
      expect(await page.locator("body").innerText()).not.toContain(
        "private-provider-diagnostic",
      );
      expect(await page.locator("body").innerText()).not.toContain(
        "private-read-fixture",
      );
      await expect(
        page.getByRole("button", {
          name: /^(Deploy|Retry release|Cancel release)$/,
        }),
      ).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page
        .getByRole("link", { name: "Back to deployment history" })
        .click();
      await expect(table).toBeVisible();
      await page.goBack();
      await expect(steps).toBeVisible();
      await page.goForward();
      await expect(table).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    // Real BFF/Platform/PostgreSQL reads: active history and detail converge
    // without manual refresh. No Workflow/provider effects are created.
    await db
      .update(schema.deployments)
      .set({ status: "building" })
      .where(eq(schema.deployments.id, desiredId));
    await page.goto(
      new URL(`/projects/${publicId}/deployments`, dashboardUrl).href,
    );
    const history = page.getByRole("region", {
      name: "Deployment history",
      exact: true,
    });
    const row = history
      .getByRole("row")
      .filter({ hasText: formatDeploymentId(desiredId) });
    await expect(row.getByText("Releasing", { exact: true })).toBeVisible();
    await db
      .update(schema.deployments)
      .set({ status: "failed" })
      .where(eq(schema.deployments.id, desiredId));
    await expect(row.getByText("Failed", { exact: true })).toBeVisible({
      timeout: dashboardQueryPolicy.activeReleaseRefreshMs * 2,
    });
    await db
      .update(schema.deployments)
      .set({ status: "building" })
      .where(eq(schema.deployments.id, desiredId));
    await row
      .getByRole("link", { name: formatDeploymentId(desiredId) })
      .click();
    const detail = page.getByRole("region", {
      name: "Deployment detail",
      exact: true,
    });
    await expect(detail.getByText("Releasing", { exact: true })).toBeVisible();
    await db.transaction(async (tx) => {
      await tx
        .update(schema.deploymentSteps)
        .set({ status: "succeeded" })
        .where(eq(schema.deploymentSteps.deploymentId, desiredId));
      await tx
        .update(schema.deployments)
        .set({ status: "succeeded", finishedAt: new Date() })
        .where(eq(schema.deployments.id, desiredId));
      await tx
        .update(schema.projects)
        .set({ activeDeploymentId: desiredId })
        .where(eq(schema.projects.id, projectId));
    });
    await expect(
      detail.getByText("Succeeded", { exact: true }).first(),
    ).toBeVisible({
      timeout: dashboardQueryPolicy.activeReleaseRefreshMs * 2,
    });
    await expect(detail.getByText("Live", { exact: true })).toBeVisible();
  } finally {
    await db
      .update(schema.projects)
      .set({
        activeDeploymentId: null,
        desiredDeploymentId: null,
        name: originalProject.name,
      })
      .where(eq(schema.projects.id, projectId));
    await db
      .delete(schema.deployments)
      .where(inArray(schema.deployments.id, ids));
    await db
      .delete(schema.developmentCheckpoints)
      .where(inArray(schema.developmentCheckpoints.id, checkpointIds));
    await db
      .delete(schema.developmentSourceBackups)
      .where(eq(schema.developmentSourceBackups.id, sourceId));
    await db
      .delete(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.id, snapshotId));
  }
  if (returnViewport) await page.setViewportSize(returnViewport);
  await page.goto(returnUrl);
  await expect(
    page.getByRole("button", { name: "Refresh Projects" }),
  ).toBeVisible();
}

// Measure actual compiled CSS in Chromium, including every reserved semantic tone.
// These temporary spans exercise visual tokens only, not invented product states.
async function reviewStatusTheme(page: Page) {
  const ratios = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Missing color measurement canvas");
    const probe = document.createElement("span");
    document.body.append(probe);
    try {
      return ["success", "warning", "danger", "information", "neutral"].map(
        (tone) => {
          probe.style.backgroundColor = `var(--status-${tone})`;
          probe.style.color = `var(--status-${tone}-foreground)`;
          probe.style.border = `1px solid var(--status-${tone}-border)`;
          const style = getComputedStyle(probe);
          const luminances = [
            style.color,
            style.backgroundColor,
            style.borderTopColor,
          ].map((color) => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            const linear = Array.from(context.getImageData(0, 0, 1, 1).data)
              .slice(0, 3)
              .map((value) => {
                const srgb = value / 255;
                return srgb <= 0.04045
                  ? srgb / 12.92
                  : ((srgb + 0.055) / 1.055) ** 2.4;
              });
            return (
              (linear[0] ?? 0) * 0.2126 +
              (linear[1] ?? 0) * 0.7152 +
              (linear[2] ?? 0) * 0.0722
            );
          });
          const [text = 0, background = 0, border = 0] = luminances;
          return {
            tone,
            color: style.color,
            backgroundColor: style.backgroundColor,
            borderColor: style.borderTopColor,
            text:
              (Math.max(text, background) + 0.05) /
              (Math.min(text, background) + 0.05),
            border:
              (Math.max(border, background) + 0.05) /
              (Math.min(border, background) + 0.05),
          };
        },
      );
    } finally {
      probe.remove();
    }
  });
  for (const ratio of ratios) {
    expect(ratio.text, `${ratio.tone} text contrast`).toBeGreaterThanOrEqual(
      4.5,
    );
    // Border is decorative; verify it remains distinguishable against the badge fill.
    expect(
      ratio.border,
      `${ratio.tone} border contrast`,
    ).toBeGreaterThanOrEqual(3);
  }
  for (const badge of await page.locator('[data-slot="status-badge"]').all()) {
    await expect(badge).toBeVisible();
    const tone = await badge.getAttribute("data-tone");
    const expected = ratios.find((ratio) => ratio.tone === tone);
    if (!expected) throw new Error("Unknown rendered status tone");
    // The inherited Badge transition briefly exposes interpolated colors after
    // a tone/theme change. Observe its settled recipe instead of sleeping.
    await expect
      .poll(() =>
        badge.evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            color: style.color,
            backgroundColor: style.backgroundColor,
            borderColor: style.borderTopColor,
            wraps:
              style.whiteSpace === "normal" &&
              element.scrollWidth <= element.clientWidth,
          };
        }),
      )
      .toEqual({
        color: expected.color,
        backgroundColor: expected.backgroundColor,
        borderColor: expected.borderColor,
        wraps: true,
      });
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

try {
  await postgres.admitEmail(email);
  await postgres.admitEmail(secondEmail);
  const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
    method: "POST",
    headers: { Origin: authUrl, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Local dashboard acceptance",
      email,
      password,
    }),
  });
  if (!signup.ok)
    throw new Error(`Local signup failed with HTTP ${signup.status}`);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.goto(dashboardUrl);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  let documents = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documents++;
  });
  const signInRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/sign-in")
      signInRequests.push(request.method());
  });
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page.getByLabel("Email")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  if (signInRequests.length !== 0)
    throw new Error("Invalid local sign-in sent a request");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  try {
    await page
      .getByRole("heading", { name: "How would you like to get started?" })
      .waitFor({
        state: "visible",
        timeout: 10_000,
      });
  } catch {
    const status = (
      await page.request.get(new URL("/api/identity", dashboardUrl).toString())
    ).status();
    const errors = await page
      .locator('[data-slot="field-error"]')
      .allTextContents();
    throw new Error(
      `Local sign-in did not establish a session: requests=${signInRequests.length}, identity=${status}, errors=${errors.join(";")}`,
    );
  }
  if (signInRequests.length !== 1)
    throw new Error(
      `Expected one local sign-in request, received ${signInRequests.length}`,
    );
  if (
    documents !== 0 ||
    new URL(page.url()).origin !== new URL(dashboardUrl).origin
  )
    throw new Error("Dashboard login navigated outside the SPA");
  const identity = await page.request.get(
    new URL("/api/identity", dashboardUrl).toString(),
  );
  if (identity.status() !== 200)
    throw new Error("Local identity read was not authorized");
  const firstScope = ((await identity.json()) as { accountScope: string })
    .accountScope;
  if (!/^[0-9a-f]{64}$/.test(firstScope))
    throw new Error("Local identity lacks a verified opaque account scope");
  const cookies = await context.cookies(dashboardUrl);
  if (
    !cookies.some(
      (cookie) => cookie.name.includes("better-auth") && cookie.httpOnly,
    )
  )
    throw new Error("Local session cookie was not HttpOnly");
  if (
    (await context.cookies("http://localhost:5173")).some((cookie) =>
      cookie.name.includes("better-auth"),
    )
  )
    throw new Error(
      "Local session cookie crossed into the cloud-backed loopback host",
    );
  if (process.argv.includes("--source-download")) {
    await reviewSourceDownload(page, dashboardUrl, databaseUrl, (id) =>
      ownedProjectIds.push(id),
    );
    await context.close();
  } else if (process.argv.includes("--first-project-experience")) {
    await reviewFirstProjectExperience(
      page,
      dashboardUrl,
      databaseUrl,
      email,
      (id) => ownedProjectIds.push(id),
    );
    await context.close();
  } else if (process.argv.includes("--creation-destination")) {
    await reviewProjectDestination(page, dashboardUrl, (id) =>
      ownedProjectIds.push(id),
    );
    await context.close();
  } else if (process.argv.includes("--first-project")) {
    const effects: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/projects") && request.method() !== "GET")
        effects.push(path);
    });
    await expect(page).toHaveURL(`${dashboardUrl}/projects/new`);
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await page.screenshot({
      path: "/tmp/task363-first-project-desktop.png",
      fullPage: true,
    });
    await expect(page.getByLabel("Search Projects")).toHaveCount(0);
    const observation = await page.request.get(
      `${dashboardUrl}/api/projects?include_archived=true`,
    );
    expect(observation.status()).toBe(200);
    expect((await observation.json()).data).toEqual([]);
    for (let visit = 0; visit < 2; visit++) {
      await page.goto(dashboardUrl);
      await expect(
        page.getByRole("heading", {
          name: "How would you like to get started?",
        }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Read the Guide" }).click();
      await expect(
        page.getByRole("heading", { name: "Guide", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Projects", exact: true }).click();
      await expect(
        page.getByRole("heading", {
          name: "How would you like to get started?",
        }),
      ).toBeVisible();
      await page.goBack();
      await expect(
        page.getByRole("heading", { name: "Guide", exact: true }),
      ).toBeVisible();
    }
    await page.goto(`${dashboardUrl}/account`);
    await expect(
      page.getByRole("heading", { name: "Account", exact: true }),
    ).toBeVisible();
    await page.goto(`${dashboardUrl}/projects/new`);
    await page.getByRole("link", { name: "Choose the setup myself" }).click();
    await page.getByRole("radio", { name: "Basic", exact: true }).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Project name").fill("Unsaved choices");
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByLabel("Project name")).toHaveValue(
      "Unsaved choices",
    );
    await page.screenshot({
      path: "/tmp/task363-first-project-mobile.png",
      fullPage: true,
    });
    const fixtureUser = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!fixtureUser) throw new Error("Owned local user missing");
    const workspace = await resolveUserWorkspace(db, fixtureUser.id);
    if (!workspace) throw new Error("Owned local Workspace missing");
    const id = newUuidV7();
    ownedProjectIds.push(id);
    await db.insert(schema.projects).values({
      id,
      workspaceId: workspace.id,
      name: "Archived landing fixture",
      slug: `landing-${id}`,
      databaseEnabled: false,
      archivedAt: new Date(),
    });
    await page.goto(dashboardUrl);
    await expect(
      page.getByRole("link", { name: "Archived landing fixture" }),
    ).toBeVisible();
    await expect(page.getByText("Archived", { exact: true })).toBeVisible();
    expect(effects).toEqual([]);
    await context.close();
    console.log(
      "Real-local first-Project routing passed: session/BFF/PostgreSQL empty and archived reads, repeat replacement/Back/Guide/Account, retained mobile Form, zero provider mutations; owned cleanup follows.",
    );
  } else if (process.argv.includes("--shell-navigation")) {
    for (let sample = 0; sample < 3; sample++) {
      await page.goto(dashboardUrl);
      await expect(
        page.getByRole("heading", {
          name: "How would you like to get started?",
        }),
      ).toBeVisible();
      await reviewShellNavigation(page);
    }
    await context.close();
    console.log("Focused real-local shell navigation journey passed.");
  } else if (process.argv.includes("--deployments")) {
    const fixtureUser = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!fixtureUser) throw new Error("Local fixture user missing");
    const workspace = await resolveUserWorkspace(db, fixtureUser.id);
    if (!workspace) throw new Error("Local fixture Workspace missing");
    const id = newUuidV7();
    ownedProjectIds.push(id);
    await db.insert(schema.projects).values({
      id,
      workspaceId: workspace.id,
      name: "Deployment read fixture",
      slug: `read-fixture-${id}`,
      developmentState: "started",
      developmentCheckpointSequence: 1,
      databaseEnabled: true,
    });
    await page.goto(dashboardUrl);
    await expect(
      page.getByRole("button", { name: "Refresh Projects" }),
    ).toBeVisible();
    await reviewDeployments(page, id);
    await context.close();
    console.log("Focused real-local deployment read journey passed.");
  } else if (process.argv.includes("--dashboard-ux")) {
    const fixtureUser = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!fixtureUser) throw new Error("Local fixture user missing");
    const workspace = await resolveUserWorkspace(db, fixtureUser.id);
    if (!workspace) throw new Error("Local fixture Workspace missing");
    const id = newUuidV7();
    ownedProjectIds.push(id);
    await db.insert(schema.projects).values({
      id,
      workspaceId: workspace.id,
      name: "Integrated presentation fixture",
      slug: `read-fixture-${id}`,
      developmentState: "started",
      databaseEnabled: true,
      developmentCheckpointSequence: 1,
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: dashboardUrl,
    });
    await reviewDashboardUx(page, formatProjectId(id), email, chooseAppearance);
    await context.close();
  } else if (accountGuideOnly) {
    // Reuse the actual backend journeys without unrelated Project fixtures.
    await reviewAccount(page, email);
    await reviewAccountSecurity(page, browser, dashboardUrl, email, password);
    await reviewDashboardAppearance(page);
    await expect(page).toHaveURL(`${dashboardUrl}/projects/new`);
    await expect(
      page.getByRole("heading", {
        name: "How would you like to get started?",
      }),
    ).toBeVisible();
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: dashboardUrl,
    });
    for (const dark of [false, true]) {
      await chooseAppearance(page, dark);
      await page.goto(`${dashboardUrl}/guide`);
      await reviewGuide(page);
      await page.goto(dashboardUrl);
      await expect(
        page.getByRole("heading", {
          name: "How would you like to get started?",
          exact: true,
        }),
      ).toBeVisible();
    }
    await context.close();
    console.log(
      "Focused real-local Account/Security/Appearance/Guide journey passed.",
    );
  } else {
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeVisible();
    await expect(page.getByText("Connection URL", { exact: true })).toHaveCount(
      0,
    );
    await reviewAccount(page, email);
    await reviewAccountSecurity(page, browser, dashboardUrl, email, password);
    await reviewDashboardAppearance(page);
    await expect(page).toHaveURL(`${dashboardUrl}/projects/new`);
    await expect(
      page.getByRole("heading", {
        name: "How would you like to get started?",
      }),
    ).toBeVisible();
    await page.goto(`${dashboardUrl}/guide`);
    await page.getByText("Connect your AI assistant", { exact: true }).click();
    await reviewOnboarding(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: dashboardUrl,
    });
    await page.getByRole("button", { name: "Copy connection URL" }).click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Copied—paste it into your assistant." }),
    ).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "http://localhost:8787/mcp",
    );
    await page.locator("summary", { hasText: "Start your first app" }).click();
    await page
      .getByRole("button", { name: "Copy prompt: Start your first app" })
      .click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Copied—paste it into your assistant." }),
    ).toHaveCount(2);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      promptRecipes.find((recipe) => recipe.title === "Start your first app")
        ?.prompt,
    );
    await page.goto(dashboardUrl);
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeVisible();
    await reviewShellNavigation(page);
    // Read-only fixture rows avoid compute provisioning; all browser reads still use
    // the real BFF, ProjectsService, authorization, cursor SQL and PostgreSQL.
    const fixtureUser = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!fixtureUser) throw new Error("Local fixture user missing");
    const workspace = await resolveUserWorkspace(db, fixtureUser.id);
    if (!workspace) throw new Error("Local fixture Workspace missing");
    const fixtureActivity = Date.now();
    const rows = Array.from({ length: 21 }, (_, index) => {
      const id = newUuidV7();
      ownedProjectIds.push(id);
      return {
        databaseEnabled: true,
        id,
        workspaceId: workspace.id,
        name: `Read fixture ${String(index).padStart(2, "0")} 長い 🦊`,
        slug: `read-fixture-${id}`,
        developmentState: "started" as const,
        // Incomplete durable history must fail closed before workspace hydration.
        developmentCheckpointSequence: 1,
        // UUIDs generated within one millisecond have random payload ordering.
        // Give this pagination fixture distinct authoritative activity timestamps.
        lastActivityAt: new Date(fixtureActivity + index),
      };
    });
    const first = rows[0];
    const last = rows.at(-1);
    if (!first || !last) throw new Error("Project fixture rows missing");
    // Separate mutation fixtures preserve the read-only pagination ordering.
    const databaseRows = [0, 1].map((index) => {
      const id = newUuidV7();
      ownedProjectIds.push(id);
      return {
        id,
        workspaceId: workspace.id,
        name: `Database fixture ${index}`,
        slug: `database-fixture-${id}`,
        databaseEnabled: false,
        developmentCheckpointSequence: 0,
      };
    });
    const databaseFirst = databaseRows[0];
    const databaseSecond = databaseRows[1];
    if (!databaseFirst || !databaseSecond)
      throw new Error("Database fixtures missing");
    await db.insert(schema.projects).values(databaseRows);
    await reviewProjectDatabaseSettings(
      page,
      [formatProjectId(databaseFirst.id), formatProjectId(databaseSecond.id)],
      chooseAppearance,
    );
    for (const row of databaseRows) {
      const enabledRow = await db.query.projects.findFirst({
        where: eq(schema.projects.id, row.id),
      });
      expect(enabledRow?.databaseEnabled).toBe(true);
      expect(enabledRow?.databaseEnabledAt).toBeInstanceOf(Date);
      expect(enabledRow?.lastActivityAt).toEqual(enabledRow?.databaseEnabledAt);
      expect(enabledRow?.developmentCheckpointSequence).toBe(0);
      expect(enabledRow?.activeDeploymentId).toBeNull();
      await db.delete(schema.projects).where(eq(schema.projects.id, row.id));
    }
    await db.insert(schema.projects).values(rows);
    await reviewDashboardUx(
      page,
      formatProjectId(first.id),
      email,
      chooseAppearance,
    );
    await page.getByRole("button", { name: "Refresh Projects" }).click();
    await expect(page.getByRole("link", { name: last.name })).toBeVisible();
    const projectsTable = page.getByRole("table", {
      name: "Projects ordered by recent activity",
    });
    await expect(projectsTable.getByRole("row")).toHaveCount(21);
    await expect(
      page.getByText("20 Projects loaded", { exact: true }),
    ).toBeVisible();
    await expect(
      projectsTable.getByRole("columnheader", { name: "Lifecycle" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Guide" }).click();
    await expect(page.getByRole("heading", { name: "Guide" })).toBeVisible();
    await reviewGuide(page);
    await page.getByRole("link", { name: "View Projects" }).click();
    await expect(page.getByRole("link", { name: last.name })).toBeVisible();
    await page.getByRole("button", { name: "Load more Projects" }).click();
    await expect(page.getByRole("link", { name: first.name })).toBeVisible();
    await expect(projectsTable.getByRole("row")).toHaveCount(22);
    await expect(
      page.getByText("21 Projects loaded", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Search Projects").fill("Read fixture 00");
    await expect(page.getByRole("link", { name: first.name })).toBeVisible();
    await expect(page.getByRole("link", { name: last.name })).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel("Search Projects")).toHaveValue(
      "Read fixture 00",
    );
    await page.getByRole("link", { name: first.name }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Working · Private", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "Live · Public" }).click();
    await expect(
      page.getByText("Not published yet", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy live link" }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Working · Private" }).click();
    await expect(page.getByText("Your app is resting")).toBeVisible();
    // These are DB read fixtures with incomplete source history: observation must not wake compute.
    const workspaceResponse = await page.request.get(
      new URL(
        `/api/projects/${formatProjectId(first.id)}/workspace`,
        dashboardUrl,
      ).toString(),
    );
    if (workspaceResponse.status() !== 200)
      throw new Error(
        `Workspace observation failed: ${workspaceResponse.status()}`,
      );
    const workspaceState = await workspaceResponse.json();
    expect(WorkspaceStateSchema.parse(workspaceState)).toEqual(workspaceState);
    expect(workspaceState.development_process).toEqual({
      status: "not_running",
    });
    expect(workspaceState.preview).toEqual({
      status: "unavailable",
      reason: "workspace_not_ready",
    });
    expect(Object.keys(workspaceState.workspace)).toEqual(["status"]);
    const otherWorkspace = await page.request.get(
      new URL(
        `/api/projects/${formatProjectId(newUuidV7())}/workspace`,
        dashboardUrl,
      ).toString(),
    );
    if (otherWorkspace.status() !== 404)
      throw new Error("Workspace observation did not authorize the Project");
    if (!page.url().includes(formatProjectId(first.id)))
      throw new Error("Project selection lost public identity");
    await page.reload();
    await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
    await page.goBack();
    await expect(
      page.getByRole("link", { name: "Live · Public" }),
    ).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(
      page.getByRole("link", { name: "Working · Private" }),
    ).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(page.getByLabel("Search Projects")).toHaveValue(
      "Read fixture 00",
    );
    await page.setViewportSize({ width: 375, height: 812 });
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
    )
      throw new Error("Projects overflow narrow viewport");
    const scrollRegion = page.getByRole("region", {
      name: "Projects table",
      exact: true,
    });
    await expect(
      projectsTable.getByRole("columnheader", { name: "Created", exact: true }),
    ).toBeHidden();
    await scrollRegion.focus();
    await expect(scrollRegion).toBeFocused();
    // The responsive table reflows dates beneath the name instead of requiring
    // horizontal scrolling. Keep its labelled keyboard region and full facts.
    await expect(
      projectsTable.getByText(first.slug, { exact: true }),
    ).toBeVisible();
    await expect(
      projectsTable.locator("dt").filter({ hasText: /^Created$/ }),
    ).toBeVisible();
    await expect(
      projectsTable.locator("dt").filter({ hasText: /^Last activity$/ }),
    ).toBeVisible();
    expect(
      await scrollRegion.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Clear search", exact: true })
      .click();
    await expect(page.getByLabel("Search Projects")).toHaveValue("");
    // Task 186: presentation and recovery over real scoped BFF/Platform/DB reads.
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 812 },
      { width: 640, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      await page
        .getByLabel("Search Projects")
        .fill("No matching Project <fixture>");
      await expect(
        page.getByRole("heading", {
          name: "No Projects match “No matching Project <fixture>”",
        }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Clear search", exact: true })
        .click();
      await expect(page.getByRole("link", { name: last.name })).toBeVisible();
      await page.getByRole("link", { name: last.name }).focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: last.name, level: 1 }),
      ).toBeVisible();
      await expect(page.getByText("Active", { exact: true })).toBeVisible();
      await expect(page.getByText("Asleep", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
      await expect(page.getByText("Your app is resting")).toBeVisible();
      const refreshAction = page.getByRole("button", {
        name: "Refresh working app status",
        exact: true,
      });
      await refreshAction.focus();
      await expect(refreshAction).toBeFocused();
      expect(
        await refreshAction.evaluate(
          (element) => getComputedStyle(element).boxShadow,
        ),
      ).not.toBe("none");
      for (const name of ["Refresh working app status", "Overview"]) {
        const action =
          name === "Overview"
            ? page.getByRole("link", { name })
            : page.getByRole("button", { name, exact: true });
        const box = await action.boundingBox();
        if (!box || box.height < 24)
          throw new Error("Dashboard action target is too small");
      }
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
      )
        throw new Error("Project overview overflowed the viewport");
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Projects", exact: true })
        .click();
      await expect(page.getByRole("link", { name: last.name })).toBeVisible();
      await expect(page.locator("#main")).toBeFocused();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
      )
        throw new Error("Projects overflowed the viewport");
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(
      page.getByRole("dialog", { name: "Navigation" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Guide", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(
      0,
    );
    await expect(page.locator("#main")).toBeFocused();
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "Projects", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(
      0,
    );
    await page.getByRole("link", { name: last.name }).click();
    // Cold development never issues a capability; direct POST still fails at Platform.
    await expect(page.getByText("Your app is resting")).toBeVisible();
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
    const coldPreview = await page.request.post(
      new URL(
        `/api/projects/${formatProjectId(last.id)}/workspace/preview-url`,
        dashboardUrl,
      ).toString(),
      { headers: { Origin: new URL(dashboardUrl).origin } },
    );
    const directPreviewUrl = new URL(
      `/v1/projects/${formatProjectId(last.id)}/workspace/preview-url`,
      platformUrl,
    ).toString();
    const humanCookie = (await context.cookies(dashboardUrl))
      .map(({ name, value }) => `${name}=${value}`)
      .join("; ");
    // Real Auth, Platform and PostgreSQL: Origin cannot promote bearer authority.
    for (const headers of [
      { Cookie: "", Origin: new URL(platformUrl).origin },
      {
        Cookie: "",
        Authorization: "Bearer task-387-invalid",
        Origin: new URL(platformUrl).origin,
      },
      {
        Cookie: humanCookie,
        Authorization: "Bearer task-387-invalid",
        Origin: new URL(platformUrl).origin,
      },
      {
        Cookie: "better-auth.session_token=invalid",
        Origin: new URL(platformUrl).origin,
      },
    ]) {
      const denied = await page.request.post(directPreviewUrl, { headers });
      expect(denied.status()).toBe(401);
      expect(denied.headers()["cache-control"]).toBe("no-store");
      expect((await denied.json()).code).toBe("auth.required");
    }
    const directHuman = await page.request.post(directPreviewUrl, {
      headers: { Cookie: humanCookie, Origin: new URL(platformUrl).origin },
    });
    expect(directHuman.status()).toBe(503);
    expect((await directHuman.json()).code).toBe("workspace.unavailable");
    expect(directHuman.headers()["cache-control"]).toBe("no-store");
    expect(coldPreview.status()).toBe(503);
    expect((await coldPreview.json()).code).toBe("workspace.unavailable");
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Asleep", { exact: true })).toBeVisible();
    // Controlled stale browser observation only; capability rejection remains the real BFF/Platform path.
    const statusUrl = new URL(
      `/api/projects/${formatProjectId(last.id)}/workspace`,
      dashboardUrl,
    ).toString();
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 812 },
      { width: 640, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      let staleReady = true;
      await page.route(statusUrl, async (route) => {
        if (staleReady) {
          staleReady = false;
          await route.fulfill({
            json: {
              workspace: { status: "ready" },
              preview_start: { status: "available", reason: "none" },
              development_process: { status: "running" },
              preview: { status: "available", reason: "none" },
            },
          });
        } else await route.continue();
      });
      try {
        const rejection = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname ===
            `/api/projects/${formatProjectId(last.id)}/workspace/preview-start`,
        );
        await page.reload();
        await page
          .getByRole("button", { name: "Start preview", exact: true })
          .click();
        expect((await rejection).status()).toBe(503);
        await expect(page.getByText("Your app is resting")).toBeVisible();
        await expect(page.locator('iframe[title="Working app"]')).toHaveCount(
          0,
        );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);
      } finally {
        await page.unroute(statusUrl);
      }
    }
    await reviewWorkingAppEmbedding(page, formatProjectId(last.id));
    if (process.argv.includes("--working-app-hmr")) {
      const hmrContext = await browser.newContext({
        storageState: await context.storageState(),
      });
      const hmrPage = await hmrContext.newPage();
      try {
        await hmrPage.goto(page.url());
        await reviewWorkingAppHmr(hmrPage, formatProjectId(last.id));
      } finally {
        await hmrContext.close();
      }
    }
    // Frontend fixture evidence for presentation only: actual workspace reads above
    // prove the cold state; these controlled observations exercise other visual states.
    for (const dark of [false, true]) {
      await chooseAppearance(page, dark);
      for (const viewport of [
        { width: 1280, height: 720 },
        { width: 375, height: 812 },
        { width: 640, height: 360 },
      ]) {
        await page.setViewportSize(viewport);
        for (const [status, label, tone] of [
          ["ready", "Unavailable", "danger"],
          ["cold", "Asleep", "neutral"],
          ["stopped", "Stopped", "neutral"],
          ["query-error", "Unavailable", "danger"],
        ]) {
          await page.route(statusUrl, (route) =>
            status === "query-error"
              ? route.fulfill({ status: 503, json: {} })
              : route.fulfill({ json: { workspace: { status } } }),
          );
          try {
            await page
              .getByRole("button", {
                name: "Refresh working app status",
                exact: true,
              })
              .click();
            await expect(
              page.getByText(label, { exact: true }),
            ).toHaveAttribute("data-tone", tone ?? "");
            await expect(
              page.getByText("Active", { exact: true }),
            ).toHaveAttribute("data-tone", "success");
            await reviewStatusTheme(page);
            const badge = page.getByText(label, { exact: true });
            // Synthetic future/localized label stress; restore before later interactions.
            await badge.evaluate((element) => {
              element.textContent =
                "A much longer localized development status label ".repeat(6);
            });
            try {
              await reviewStatusTheme(page);
            } finally {
              await page
                .locator('[data-slot="status-badge"]')
                .last()
                .evaluate((element, label) => {
                  element.textContent = label ?? "";
                }, label);
            }
          } finally {
            await page.unroute(statusUrl);
          }
        }
      }
    }
    await chooseAppearance(page, false);
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Projects", exact: true })
      .click();
    // Change only owned read fixtures; the list's archived filter remains server-owned.
    await db
      .update(schema.projects)
      .set({ archivedAt: new Date() })
      .where(
        inArray(
          schema.projects.id,
          rows.map((row) => row.id),
        ),
      );
    await page
      .getByRole("button", { name: "Include archived", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "No active Projects" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Include archived Projects", exact: true })
      .click();
    await expect(page.getByRole("link", { name: last.name })).toBeVisible();
    for (const dark of [false, true]) {
      await chooseAppearance(page, dark);
      await expect(
        page.getByText("Archived", { exact: true }).first(),
      ).toHaveAttribute("data-tone", "neutral");
      await reviewStatusTheme(page);
    }
    await chooseAppearance(page, false);
    await page.getByRole("link", { name: last.name }).click();
    await expect(page.getByRole("heading", { name: last.name })).toBeVisible();
    await page
      .getByRole("button", { name: "Refresh Project", exact: true })
      .click();
    await expect(page.getByText("Archived", { exact: true })).toBeVisible();
    for (const dark of [false, true]) {
      await chooseAppearance(page, dark);
      await expect(page.getByText("Archived", { exact: true })).toHaveAttribute(
        "data-tone",
        "neutral",
      );
      await reviewStatusTheme(page);
    }
    await chooseAppearance(page, false);
    await page
      .getByRole("button", { name: "Refresh working app status", exact: true })
      .click();
    await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
    await expect(page.getByRole("alert")).toContainText(
      "Working app could not be loaded. Try again.",
    );
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Projects", exact: true })
      .click();
    await db
      .update(schema.projects)
      .set({ archivedAt: null })
      .where(
        inArray(
          schema.projects.id,
          rows.map((row) => row.id),
        ),
      );
    const assistantRow = {
      databaseEnabled: true,
      id: newUuidV7(),
      workspaceId: workspace.id,
      name: "Assistant added fixture",
      slug: `assistant-${randomUUID()}`,
    };
    ownedProjectIds.push(assistantRow.id);
    await db.insert(schema.projects).values(assistantRow);
    await page.getByRole("button", { name: "Refresh Projects" }).click();
    await expect(
      page.getByRole("link", { name: assistantRow.name }),
    ).toBeVisible();
    await reviewDeployments(page, first.id);
    await page.getByRole("button", { name: "Account", exact: true }).click();
    const revokedCookie = (await context.cookies(dashboardUrl))
      .map(({ name, value }) => `${name}=${value}`)
      .join("; ");
    const documentsBeforeLogout = documents;
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    if (
      (
        await page.request.get(
          new URL("/api/identity", dashboardUrl).toString(),
        )
      ).status() !== 401
    )
      throw new Error("Local sign-out did not revoke the session");
    const revokedPreview = await page.request.post(directPreviewUrl, {
      headers: { Cookie: revokedCookie, Origin: new URL(platformUrl).origin },
    });
    expect(revokedPreview.status()).toBe(401);
    expect((await revokedPreview.json()).code).toBe("auth.required");
    const loggedOutAccount = await page.request.get(
      new URL("/api/account", dashboardUrl).toString(),
    );
    expect(loggedOutAccount.status()).toBe(401);
    expect(await loggedOutAccount.text()).not.toContain(email);
    if (documents !== documentsBeforeLogout)
      throw new Error("Sign-out reloaded the document");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("incorrect-local-test-password");
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Sign in failed");
    if ((await page.getByLabel("Password").inputValue()) !== "")
      throw new Error("Failed local sign-in retained a password in the form");
    if (
      (
        await page.request.get(
          new URL("/api/identity", dashboardUrl).toString(),
        )
      ).status() !== 401
    )
      throw new Error("Failed local sign-in established a session");
    await page.getByRole("link", { name: "Sign up", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Create your account" }),
    ).toBeVisible();
    const signupDocuments = documents;
    await page.getByLabel("Email").fill(secondEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Password").press("Enter");
    await expect(
      page.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Assistant added fixture" }),
    ).toHaveCount(0);
    if (documents !== signupDocuments)
      throw new Error("Signup reloaded the document");
    const secondIdentity = await page.request.get(
      new URL("/api/identity", dashboardUrl).toString(),
    );
    if (
      secondIdentity.status() !== 200 ||
      ((await secondIdentity.json()) as { accountScope: string })
        .accountScope === firstScope
    )
      throw new Error(
        "Local account switch reused the previous identity scope",
      );
    await reviewAccount(page, secondEmail);
    await expect(page.getByText(email, { exact: true })).toHaveCount(0);
    // Preserve committed Set-Cookie headers but discard the acknowledgement:
    // the real backend mutates once; the SPA must inspect rather than replay.
    await page.setViewportSize({ width: 1280, height: 720 });
    const peer = await context.newPage();
    await peer.goto(dashboardUrl);
    await expect(
      peer.getByRole("heading", { name: "How would you like to get started?" }),
    ).toBeVisible();
    let lostLogoutRequests = 0;
    await page.route("**/api/sign-out", async (route) => {
      lostLogoutRequests++;
      const response = await route.fetch();
      if (response.status() !== 204)
        throw new Error("Expected committed backend logout");
      await route.fulfill({
        response,
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await expect(
      peer.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    if (lostLogoutRequests !== 1)
      throw new Error("Unknown logout was replayed");
    await peer.close();
    let lostLoginRequests = 0;
    await page.route("**/api/sign-in", async (route) => {
      lostLoginRequests++;
      const response = await route.fetch();
      if (response.status() !== 204)
        throw new Error("Expected committed backend login");
      await route.fulfill({
        response,
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Password").press("Enter");
    await expect(
      page.getByRole("heading", { name: "Create a Project", exact: true }),
    ).toBeVisible();
    const recoveredIdentity = await page.request.get(
      new URL("/api/identity", dashboardUrl).toString(),
    );
    expect(recoveredIdentity.status()).toBe(200);
    expect((await recoveredIdentity.json()).accountScope).toBe(firstScope);
    if (lostLoginRequests !== 1) throw new Error("Unknown login was replayed");
    if (documents !== signupDocuments)
      throw new Error("Session recovery reloaded the document");
    // A denied signup must stay in the SPA and receive no session.
    const deniedContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const deniedPage = await deniedContext.newPage();
    await deniedPage.goto(new URL("/signup", dashboardUrl).href);
    await deniedPage
      .getByLabel("Email")
      .fill(`denied-${randomUUID()}@example.invalid`);
    await deniedPage.getByLabel("Password").fill(password);
    await deniedPage.getByRole("button", { name: "Create Account" }).click();
    await expect(deniedPage.getByRole("alert")).toContainText(
      "closed-beta access",
    );
    if (
      (await deniedContext.cookies()).some((cookie) =>
        cookie.name.includes("better-auth"),
      )
    )
      throw new Error("Denied signup installed a session");
    await deniedContext.close();
    await context.close();
    console.log(
      "Local dashboard auth/Projects/deployments/live-release-refresh/onboarding/status browser smoke passed (Chromium, light/dark, 1280x720, 375x812 and 640x360 zoom-equivalent reflow; all five status tokens text contrast >=4.5:1, border/fill >=3:1, exact rendered token colors and long-label wrapping; owned DB read fixtures, no provider provisioning).",
    );
  }
} finally {
  await browser.close();
  for (const id of ownedProjectIds)
    await db.delete(schema.projects).where(eq(schema.projects.id, id));
  for (const ownedEmail of [email, secondEmail]) {
    const ownedUser = await db.query.user.findFirst({
      where: eq(schema.user.email, ownedEmail),
    });
    if (!ownedUser) continue;
    const ownedWorkspace = await resolveUserWorkspace(db, ownedUser.id);
    if (ownedWorkspace)
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, ownedWorkspace.id));
  }
  await db.$client.end();
  try {
    try {
      await postgres.cleanup({ userEmail: secondEmail });
    } finally {
      await postgres.cleanup({ userEmail: email });
    }
  } finally {
    await postgres.close();
  }
}
