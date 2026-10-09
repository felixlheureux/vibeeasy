import { expect, type Page } from "@playwright/test";
import { ProjectResourceSchema, parseProjectId } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { createDatabaseScope } from "../../apps/platform/src/database-scope.js";
import { AdmittedIdeOperations } from "../../apps/platform/src/ide/admitted-operations.js";
import { createWorkspaceCoordinator } from "../../apps/platform/src/ide/coordinator-client.js";
import type { WorkspaceRuntime } from "../../apps/platform/src/ide/runtime.js";
import { HeadlessIdeService } from "../../apps/platform/src/ide/service.js";
import { ProjectsService } from "../../apps/platform/src/projects/service.js";
import { reviewProjectDestination } from "./project-destination.js";

/** Real session/BFF/DB journey; developer compute/coordination capabilities are controlled. */
export async function reviewFirstProjectExperience(
  page: Page,
  origin: string,
  databaseUrl: string,
  email: string,
  own: (id: string) => void,
) {
  await expect(page.getByLabel("Search Projects")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Create your first Project" }),
  ).toBeVisible();
  const project = await reviewProjectDestination(page, origin, own);
  const publicId = project.id;
  const internalId = parseProjectId(publicId);
  const readProject = async () => {
    const response = await page.request.get(
      `${origin}/api/projects/${publicId}`,
    );
    expect(response.status()).toBe(200);
    return ProjectResourceSchema.parse(await response.json());
  };
  expect((await readProject()).development_state).toBe("not_started");
  await page.goto(`${origin}/projects/${publicId}`);
  await expect(
    page.getByRole("heading", { name: "Start building with your agent" }),
  ).toBeVisible();
  await expect(page.getByText("Your app is resting")).toBeHidden();
  await page.getByRole("radio", { name: "Other", exact: true }).check();
  await expect(
    page.getByText("http://localhost:8787/mcp", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Already connected", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "3. Send your Project prompt" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Copy prompt" }).focus();
  const focusedPrompt = await page
    .getByRole("button", { name: "Copy prompt" })
    .elementHandle();
  expect((await readProject()).development_state).toBe("not_started");

  const db = createDb(databaseUrl);
  try {
    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!user) throw new Error("Owned local user missing");
    let admitted = false;
    let reads = 0;
    let releases = 0;
    // Same narrow lease/runtime seams as ide-admission.integration.test.ts.
    // This does not run a Sandbox or certify physical recovery.
    const coordinator = createWorkspaceCoordinator({
      idFromName: (id: string) => {
        expect(id).toBe(internalId);
        return id;
      },
      get: () => ({
        queueEpoch: async () => 0,
        acquire: async () => {
          admitted = true;
          return {
            status: "acquired",
            token: crypto.randomUUID(),
            expiresAt: Date.now() + 60_000,
          };
        },
        heartbeat: async () => true,
        sourceGeneration: async () => 0,
        release: async () => {
          admitted = false;
          releases++;
          return true;
        },
      }),
    } as never);
    const runtime = {
      readFile: async (id: string) => {
        expect(id).toBe(internalId);
        expect(admitted).toBe(true);
        expect((await readProject()).development_state).toBe("started");
        reads++;
        return new TextEncoder().encode("Controlled development inspection\n");
      },
    } as WorkspaceRuntime;
    const withDatabase = createDatabaseScope(databaseUrl);
    const ide = new HeadlessIdeService(
      (action) =>
        withDatabase((scopedDb) => {
          const projects = new ProjectsService(scopedDb);
          return action({
            projects,
            operations: (lease) =>
              new AdmittedIdeOperations(scopedDb, projects, runtime, lease, {
                issuePreviewUrl: async () => {
                  throw new Error("Unexpected preview capability");
                },
              }),
          });
        }),
      coordinator,
      async (id) => {
        expect(id).toBe(internalId);
        expect(admitted).toBe(true);
      },
    );
    expect(
      await ide.readText({ userId: user.id }, publicId, "README.md"),
    ).toMatchObject({
      content: "Controlled development inspection\n",
    });
    expect(reads).toBe(1);
    expect(releases).toBe(1);
    expect(admitted).toBe(false);
    await page
      .getByRole("button", { name: "Refresh Project" })
      .evaluate((element: HTMLButtonElement) => element.click());
    await expect(
      page.getByText("Development has started.", { exact: false }),
    ).toBeVisible();
    expect(
      await focusedPrompt?.evaluate(
        (element) => element === document.activeElement,
      ),
    ).toBe(true);
    await page.reload();
    await expect(page.getByText("Your app is resting")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continue in your agent" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Start building with your agent" }),
    ).toHaveCount(0);
    const workspace = await page.request.get(
      `${origin}/api/projects/${publicId}/workspace`,
    );
    expect(workspace.status()).toBe(200);
    expect((await workspace.json()).workspace.status).toBe("cold");
    expect((await readProject()).development_state).toBe("started");
    await page.goto(origin);
    await expect(
      page.getByRole("link", { name: project.name, exact: true }),
    ).toBeVisible();
    expect(reads).toBe(1);
    console.log(
      "Integrated first-Project local proof passed: real login/catalog/create/destination, passive setup not_started, controlled admitted source inspection persisted started before runtime, focus retained, reload returns cold ordinary workspace, passive reads retain history, nonempty landing; no physical Sandbox/provider claim.",
    );
  } finally {
    await db.$client.end();
  }
}
