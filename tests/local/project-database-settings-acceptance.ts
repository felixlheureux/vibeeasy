import { randomUUID } from "node:crypto";
import { chromium, expect, type Page } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import {
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { PostgresFixture } from "../cloud/providers/postgres.js";
import { reviewProjectDatabaseSettings } from "./project-database-settings.js";

const databaseUrl = process.env.DATABASE_URL;
if (
  !databaseUrl ||
  new URL(databaseUrl).pathname !== "/vibeeasy-postgres" ||
  !["localhost", "127.0.0.1"].includes(new URL(databaseUrl).hostname)
)
  throw new Error(
    "Database Settings acceptance requires local vibeeasy-postgres",
  );
const dashboardUrl = dashboardDevelopmentProfile("local").dashboardUrl;
const authUrl = getEnvironmentConfig("local").authUrl;
const email = `database-settings-${randomUUID()}@example.invalid`;
const password = `${randomUUID()}-${randomUUID()}`;
const postgres = new PostgresFixture({
  databaseUrl,
  destructiveTestsAllowed: true,
});
const dbHandle = await createConnectedDatabase({
  HYPERDRIVE: { connectionString: databaseUrl },
});
const db = dbHandle.db;
const projectIds = [newUuidV7(), newUuidV7()] as const;
let workspaceId: string | undefined;
const browser = await chromium.launch({ headless: true });
async function chooseAppearance(page: Page, dark: boolean) {
  const original = page.url();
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
  await page.goBack();
  await expect(page).toHaveURL(original);
}
try {
  await postgres.admitEmail(email);
  const signup = await fetch(new URL("/api/auth/sign-up/email", authUrl), {
    method: "POST",
    headers: { Origin: authUrl, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Database Settings acceptance",
      email,
      password,
    }),
  });
  expect(signup.status).toBe(200);
  const user = await db.query.user.findFirst({
    where: eq(schema.user.email, email),
  });
  if (!user) throw new Error("Fixture user missing");
  const workspace = await resolveUserWorkspace(db, user.id);
  if (!workspace) throw new Error("Fixture Workspace missing");
  workspaceId = workspace.id;
  await db.insert(schema.projects).values(
    projectIds.map((id, index) => ({
      id,
      workspaceId: workspace.id,
      name: `Database fixture ${index} 長い 🦊`,
      slug: `database-fixture-${id}`,
      databaseEnabled: false,
    })),
  );
  const context = await browser.newContext({
    viewport: { width: 1280, height: 812 },
  });
  const page = await context.newPage();
  await page.goto(dashboardUrl);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Projects", exact: true }),
  ).toBeVisible();
  await reviewProjectDatabaseSettings(
    page,
    [formatProjectId(projectIds[0]), formatProjectId(projectIds[1])],
    chooseAppearance,
  );
  for (const id of projectIds) {
    const row = await db.query.projects.findFirst({
      where: eq(schema.projects.id, id),
    });
    expect(row?.databaseEnabled).toBe(true);
    expect(row?.databaseEnabledAt).toBeInstanceOf(Date);
    expect(row?.lastActivityAt).toEqual(row?.databaseEnabledAt);
    expect(row?.developmentCheckpointSequence).toBe(0);
    expect(row?.activeDeploymentId).toBeNull();
    expect(await postgres.developmentCheckpointCount(id)).toBe(0);
  }
  await context.close();
  console.log(
    "Project Database Settings passed: real BFF/Platform/PostgreSQL enablement, lost acknowledgement inspection without replay, keyboard/pending/focus/reload, light/dark text and button contrast >=4.5:1, 1280/375/320px reflow; no provider resources.",
  );
} finally {
  await browser.close();
  try {
    for (const id of projectIds) await postgres.cleanup({ projectId: id });
    await postgres.cleanup({ workspaceId, userEmail: email });
  } finally {
    await dbHandle.close();
    await postgres.close();
  }
}
