import { expect, type Page } from "@playwright/test";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { ProjectResourceSchema, parseProjectId } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { buildNewProjectPrompt } from "../../apps/control-panel/src/features/getting-started/project-prompt.js";
import { createDatabaseScope } from "../../apps/platform/src/database-scope.js";
import { AdmittedIdeOperations } from "../../apps/platform/src/ide/admitted-operations.js";
import type { WorkspaceRuntime } from "../../apps/platform/src/ide/runtime.js";
import {
  createScopedCheckpointLedger,
  createScopedWorkspaceSource,
} from "../../apps/platform/src/ide/scoped-persistence.js";
import { HeadlessIdeService } from "../../apps/platform/src/ide/service.js";
import { createScopedProjects } from "../../apps/platform/src/projects/scoped-service.js";
import { ProjectsService } from "../../apps/platform/src/projects/service.js";
import { reviewProjectDestination } from "./project-destination.js";

/** Real session/BFF/DB journey; developer compute/admission capabilities are controlled. */
export async function reviewFirstProjectExperience(
  page: Page,
  origin: string,
  databaseUrl: string,
  email: string,
  own: (id: string) => void,
) {
  await expect(page.getByLabel("Search Projects")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "How would you like to get started?" }),
  ).toBeVisible();
  const effects: string[] = [];
  const record = (request: import("@playwright/test").Request) => {
    const path = new URL(request.url()).pathname;
    if (
      path === "/api/project-creation" ||
      (path.startsWith("/api/projects") && request.method() !== "GET")
    )
      effects.push(`${request.method()} ${path}`);
  };
  page.on("request", record);
  try {
    await page
      .getByRole("link", { name: "Let my AI set it up" })
      .press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await page.getByRole("radio", { name: "Claude", exact: true }).check();
    await expect(
      page.getByText(/Free accounts have a one-connector limit/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Already connected" }).click();
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.getByRole("button", { name: "Copy prompt" }).press("Enter");
    await expect(
      page.getByText("Copied—paste it into your assistant."),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      buildNewProjectPrompt(),
    );
    const list = await page.request.get(`${origin}/api/projects`);
    expect(list.status()).toBe(200);
    expect((await list.json()).data).toEqual([]);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Already connected" }),
    ).toBeVisible();
    await expect(
      page.getByText("Copied—paste it into your assistant."),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Back to setup choice" }).click();
    await expect(page).toHaveURL(`${origin}/projects/new`);
    expect(effects).toEqual([]);
  } finally {
    page.off("request", record);
  }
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
  await page
    .getByRole("radio", { name: "Other (unsupported)", exact: true })
    .check();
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

  const dbHandle = await createConnectedDatabase(databaseUrl);
  const db = dbHandle.db;
  try {
    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    if (!user) throw new Error("Owned local user missing");
    let admitted = false;
    let reads = 0;
    let releases = 0;
    // Same narrow admission/runtime seams as ide-admission.integration.test.ts.
    // This does not run a Sandbox or certify physical recovery.
    let sourceGeneration = 0;
    const admission = {
      withWorkspaceMutation: async <T>(
        id: string,
        action: (control: {
          signal: AbortSignal;
          current(): Promise<number>;
          advance(): Promise<number>;
        }) => Promise<T>,
      ) => {
        expect(id).toBe(internalId);
        admitted = true;
        try {
          return await action({
            signal: new AbortController().signal,
            current: async () => sourceGeneration,
            advance: async () => ++sourceGeneration,
          });
        } finally {
          admitted = false;
          releases++;
        }
      },
    };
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
          return action({ projects });
        }),
      admission,
      async (id) => {
        expect(id).toBe(internalId);
        expect(admitted).toBe(true);
      },
      (control) =>
        new AdmittedIdeOperations(
          null,
          createScopedProjects(withDatabase, DEFAULT_QUOTA_POLICY.projects),
          runtime,
          control,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          createScopedCheckpointLedger(withDatabase),
          undefined,
          createScopedWorkspaceSource(withDatabase),
        ),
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
    await dbHandle.close();
  }
}
