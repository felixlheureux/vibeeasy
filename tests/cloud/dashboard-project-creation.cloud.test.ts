import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  formatProjectId,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { buildNewProjectPrompt } from "../../apps/control-panel/src/features/getting-started/project-prompt.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";

const config = cloudTestConfig();
const dashboardUrl = getEnvironmentConfig("development").dashboardUrl;
if (config.platformUrl !== getEnvironmentConfig("development").platformUrl)
  throw new Error("PREFLIGHT: creation acceptance targets development only");

describe("human dashboard Project creation", () => {
  it("creates the four starter policies atomically, inspects response loss and hands existing Projects to MCP", async () => {
    const observer = new ProductionReleaseFixture(config);
    await observer.connect();
    const database = new OptionalDatabaseFixture(observer);
    let ownedWorkspaceId: string | undefined;
    let ownedEmail: string | undefined;
    try {
      await CloudAcceptanceWorld.run(config, async (world) => {
        const report = (phase: string) =>
          console.info(
            "PROJECT_CREATION_PHASE",
            JSON.stringify({ runId: world.runId, phase }),
          );
        report("OAuth discovery and empty account");
        const oauth = await CloudOAuthFlow.create(
          config.authUrl,
          world.runId,
          world.postgres,
          (email) => {
            world.userEmail = email;
            ownedEmail = email;
          },
        );
        const workspaceId = (
          await world.postgres.personalWorkspace(oauth.email)
        ).internalId;
        world.workspaceId = workspaceId;
        ownedWorkspaceId = workspaceId;
        world.client = await CloudMcpClient.authorize(
          config.platformUrl,
          oauth,
        );
        const client = world.client;
        const names = (await client.listTools()).map((tool) => tool.name);
        expect(names).toContain("projects.create");
        expect(names).toContain("projects.catalog");
        expect(names).toContain("projects.database.enable");
        expect((await client.callTool("projects.list", {})).projects).toEqual(
          [],
        );
        expect(client.instructions()).toContain(
          "Connection, brainstorming and continuation never authorize creation/reopen",
        );
        expect(client.instructions()).toContain(
          "agents decide when, without extra confirmation",
        );
        expect(client.instructions()).not.toContain("requires release intent");

        const page = await world.browser.newPage();
        page.setDefaultTimeout(30_000);
        await page.goto(dashboardUrl);
        await page.getByLabel("Email").fill(oauth.email);
        await page.getByLabel("Password").fill(oauth.password);
        await page.getByLabel("Password").press("Enter");
        await browserExpect(
          page.getByRole("heading", {
            name: "How would you like to get started?",
          }),
        ).toBeVisible();
        await browserExpect(page.getByRole("radio")).toHaveCount(0);
        await page
          .context()
          .grantPermissions(["clipboard-read", "clipboard-write"], {
            origin: dashboardUrl,
          });
        await page.getByRole("link", { name: "Let my AI set it up" }).click();
        await page.getByRole("button", { name: "Already connected" }).click();
        await page.getByRole("button", { name: "Copy prompt" }).click();
        await browserExpect(
          page.getByText("Copied—paste it into your assistant."),
        ).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
          buildNewProjectPrompt(),
        );
        expect((await client.callTool("projects.list", {})).projects).toEqual(
          [],
        );
        await page.getByRole("link", { name: "Back to setup choice" }).click();
        expect(new URL(page.url()).pathname).toBe("/projects/new");
        expect(await page.locator("main").innerText()).not.toMatch(
          /assistant creates|ask.*assistant.*create/i,
        );
        const catalogResponse = await page.request.get(
          new URL("/api/project-creation", dashboardUrl).href,
        );
        expect(catalogResponse.status()).toBe(200);
        const catalog = ProjectCreationCatalogSchema.parse(
          await catalogResponse.json(),
        );
        expect(
          ProjectCreationCatalogSchema.parse(
            await client.callTool("projects.catalog", {}),
          ),
        ).toEqual(catalog);
        expect(catalog.templates.map((entry) => entry.key).sort()).toEqual([
          "app",
          "basic",
          "game",
          "website",
        ]);

        const rows = () =>
          observer.db.query.projects.findMany({
            where: eq(schema.projects.workspaceId, workspaceId),
            limit: 10,
          });
        const noEffects = async (id: string) => {
          expect(await world.postgres.developmentCheckpointCount(id)).toBe(0);
          for (const table of [
            schema.developmentSourceBackups,
            schema.developmentDbSnapshots,
          ]) {
            expect(
              await observer.db
                .select({ id: table.id })
                .from(table)
                .where(eq(table.projectId, id))
                .limit(1),
            ).toEqual([]);
          }
          const inventory = await observer.inventory(id);
          expect(
            Object.values(inventory).every((entries) => entries.length === 0),
          ).toBe(true);
          const runtime = await world.cloudflare.inspectDiagnostics(id);
          expect(runtime.error).toBeUndefined();
          expect(runtime.matchedInstance).toBeUndefined();
          await database.noDatabase(formatProjectId(id));
        };
        const inputBodies: unknown[] = [];
        const prompts = new Map<string, string>();
        // Forward to the actual BFF/Platform. Only the acknowledgement is changed.
        let loseResponse = false;
        await page.route("**/api/projects", async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          inputBodies.push(route.request().postDataJSON());
          const response = await route.fetch({ maxRetries: 0 });
          expect(response.status()).toBe(201);
          if (loseResponse) await route.fulfill({ status: 503, json: {} });
          else await route.fulfill({ response });
        });

        for (const [key, enabled, width, dark] of [
          ["app", true, 1280, false],
          ["basic", false, 375, true],
          ["website", true, 320, false],
          ["game", false, 1280, true],
        ] as const) {
          report(`dashboard ${key}`);
          const entry = catalog.templates.find((item) => item.key === key);
          if (!entry) throw new Error("PRODUCT: starter missing from catalog");
          const name = `${entry.name} ${world.runId}`;
          await page.setViewportSize({ width, height: 812 });
          await page.goto(
            new URL("/projects/new?method=manual", dashboardUrl).href,
          );
          await page.evaluate(
            (value) => document.documentElement.classList.toggle("dark", value),
            dark,
          );
          await browserExpect(
            page.getByText(entry.description, { exact: true }),
          ).toBeVisible();
          const starter = page.getByRole("radio", {
            name: entry.name,
            exact: true,
          });
          await starter.focus();
          await page.keyboard.press("Space");
          await browserExpect(starter).toBeChecked();
          await browserExpect(starter).toBeFocused();
          await page.getByRole("button", { name: "Continue" }).focus();
          await page.keyboard.press("Enter");
          await browserExpect(
            page.getByRole("heading", { name: "Name your Project" }),
          ).toBeFocused();
          await page.getByLabel("Project name").fill("x");
          await page.getByLabel("Project name").press("Enter");
          await browserExpect(
            page.getByText("Project name must be at least 2 characters"),
          ).toBeVisible();
          await browserExpect(page.getByLabel("Project name")).toBeFocused();
          await page.getByLabel("Project name").fill(name);
          await page
            .getByLabel("What do you want to build? (optional)")
            .fill("A shared reading list");
          await page.getByLabel("Project name").press("Enter");
          await browserExpect(
            page.getByRole("heading", { name: "Capabilities and summary" }),
          ).toBeFocused();
          const checkbox = page.getByRole("checkbox");
          if (key === "app") {
            await browserExpect(checkbox).toHaveCount(0);
            await browserExpect(
              page.getByText("Database — included and required", {
                exact: true,
              }),
            ).toBeVisible();
            await browserExpect(
              page.getByText("Accounts included — required", { exact: true }),
            ).toBeVisible();
            await browserExpect(
              page.getByText(/Public signup starts open/),
            ).toBeVisible();
          } else {
            await browserExpect(checkbox).toHaveCount(1);
            await browserExpect(checkbox).not.toBeChecked();
            if (enabled) {
              await checkbox.focus();
              await page.keyboard.press("Space");
              await browserExpect(checkbox).toBeChecked();
            }
            await browserExpect(
              page.getByText("Accounts are not included with this starter."),
            ).toBeVisible();
          }
          if (key === "game")
            await browserExpect(
              page.getByText("Multiplayer — Coming later"),
            ).toBeVisible();
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          const before = inputBodies.length;
          // Website proves optional/on survives a committed creation with lost response.
          loseResponse = key === "website";
          await page
            .getByRole("button", { name: "Create Project", exact: true })
            .focus();
          await page.keyboard.press("Enter");
          if (loseResponse) {
            await browserExpect(page.getByRole("alert")).toContainText(
              "Check Projects before trying again",
            );
            await browserExpect(
              page.getByRole("button", { name: "Create Project", exact: true }),
            ).toBeDisabled();
            await page
              .getByRole("button", { name: "Check Projects", exact: true })
              .focus();
            await page.keyboard.press("Enter");
            await browserExpect(
              page.getByRole("link", { name: "Open existing Project" }),
            ).toBeVisible();
            await browserExpect(checkbox).toBeChecked();
          } else {
            await browserExpect(
              page.getByText("Project created. Continue with your assistant."),
            ).toBeVisible();
            await page
              .context()
              .grantPermissions(["clipboard-read", "clipboard-write"]);
            await page
              .getByRole("button", { name: "Copy prompt", exact: true })
              .focus();
            await page.keyboard.press("Enter");
            await browserExpect(
              page.getByText("Copied—paste it into your assistant."),
            ).toBeVisible();
            const prompt = await page.evaluate(() =>
              navigator.clipboard.readText(),
            );
            expect(prompt).toContain(name);
            expect(prompt).toContain("The Project already exists.");
            expect(prompt).toContain("A shared reading list");
            prompts.set(key, prompt);
          }
          expect(inputBodies.length).toBe(before + 1);
          expect(inputBodies.at(-1)).toEqual({
            name,
            description: "A shared reading list",
            template: key,
            database_enabled: enabled,
          });
          const persisted = (await rows()).filter((row) => row.name === name);
          expect(persisted).toHaveLength(1);
          const project = persisted[0];
          if (!project) throw new Error("PRODUCT: created Project missing");
          expect(project.databaseEnabled).toBe(enabled);
          expect(project.accountsEnabled).toBe(key === "app");
          expect(project.description).toBe("A shared reading list");
          expect(project.currentDevelopmentCheckpointId).toBeNull();
          expect(project.desiredDeploymentId).toBeNull();
          expect(project.activeDeploymentId).toBeNull();
          const version =
            await observer.db.query.projectTemplateVersions.findFirst({
              where: eq(
                schema.projectTemplateVersions.id,
                project.templateVersionId,
              ),
            });
          expect(version?.templateKey).toBe(key);
          await noEffects(project.id);
          if (!loseResponse) {
            expect(new URL(page.url()).pathname).toBe(
              `/projects/${formatProjectId(project.id)}`,
            );
            expect(new URL(page.url()).search).not.toContain("idea");
            await page.reload();
            await browserExpect(
              page.getByText(/A shared reading list/),
            ).toBeVisible();
            await browserExpect(
              page.getByText("Project created. Continue with your assistant."),
            ).toHaveCount(0);
          }
          expect(inputBodies.length).toBe(before + 1);
          await page.goto(new URL("/", dashboardUrl).href);
          await browserExpect(
            page.getByRole("link", { name, exact: true }),
          ).toBeVisible();
        }
        report("bearer rejection and existing-Project handoff");
        const bearer = oauth.identity().accessToken;
        for (const path of ["/v1/projects", "/v1/control-panel/projects"]) {
          const response = await fetch(new URL(path, config.platformUrl), {
            method: "POST",
            headers: {
              Authorization: `Bearer ${bearer}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name: `Rejected ${world.runId}`,
              template: "basic",
              database_enabled: false,
            }),
          });
          expect(response.status).toBe(path === "/v1/projects" ? 404 : 401);
          await response.body?.cancel();
        }
        expect(await rows()).toHaveLength(4);
        const basic = (await rows()).find(
          (row) => row.name === `Basic ${world.runId}`,
        );
        if (!basic) throw new Error("PRODUCT: Basic Project missing");
        world.projectId = basic.id;
        const id = formatProjectId(basic.id);
        // Provider-neutral scripted assistant: consume the actual copied prompt,
        // search/select its existing identity, inspect starter/brief, then develop.
        expect(prompts.get("basic")).toContain(basic.name);
        const found = await client.callTool("projects.search", {
          query: basic.name,
        });
        const resources = (found.projects as unknown[]).map((value) =>
          ProjectResourceSchema.parse(value),
        );
        expect(resources.map((resource) => resource.id)).toEqual([id]);
        expect(
          ProjectResourceSchema.parse(
            await client.callTool("projects.inspect", { project_id: id }),
          ).id,
        ).toBe(id);
        const readme = await client.callTool("workspace.read", {
          project_id: id,
          path: "README.md",
        });
        expect(readme.content).toEqual(expect.any(String));
        const brief = await client
          .callToolResult("workspace.read", {
            project_id: id,
            path: "PROJECT.md",
          })
          .then(
            () => "present",
            (error: Error) => error.message,
          );
        expect(brief).toContain("workspace.file_not_found");
        const enabled = ProjectResourceSchema.parse(
          await client.callTool("projects.database.enable", { project_id: id }),
        );
        expect(enabled.id).toBe(id);
        expect(enabled.database_enabled).toBe(true);
        await database.noDatabase(id);
        const recipe = await client.callTool("workspace.read", {
          project_id: id,
          path: "docs/database.md",
        });
        expect(recipe.content).toContain("projects.database.enable");
        const sourcePath = "src/client/App.tsx";
        const source = await client.callTool("workspace.read", {
          project_id: id,
          path: sourcePath,
        });
        expect(source.content).toContain("Temperature studio");
        await client.callTool("workspace.edit", {
          project_id: id,
          path: sourcePath,
          old_text: "Temperature studio",
          new_text: "Reading list prototype",
        });
        expect(
          (
            await client.callTool("workspace.read", {
              project_id: id,
              path: sourcePath,
            })
          ).content,
        ).toContain("Reading list prototype");
        const content =
          "# Project\n\nBuild a shared reading list. Database enabled; application database code is the next increment.\n";
        await client.callTool("workspace.write", {
          project_id: id,
          path: "PROJECT.md",
          content,
        });
        await client.callTool("workspace.edit", {
          project_id: id,
          path: "PROJECT.md",
          old_text: "shared reading list",
          new_text: "shared reading list with tags",
        });
        expect(
          (
            await client.callTool("workspace.read", {
              project_id: id,
              path: "PROJECT.md",
            })
          ).content,
        ).toContain("shared reading list with tags");
        expect(await rows()).toHaveLength(4);
        report("exact owned cleanup");
        // Rows are scoped to this run's newly admitted identity, including any
        // creation whose response was lost. Provider-owning Basic uses world teardown.
        for (const row of await rows()) {
          if (row.id === basic.id) continue;
          await noEffects(row.id);
          await world.postgres.cleanup({ projectId: row.id });
        }
        await page.close();
      });
      if (!ownedWorkspaceId || !ownedEmail)
        throw new Error("FIXTURE: ownership receipt missing");
      expect(
        await observer.db.query.projects.findMany({
          where: eq(schema.projects.workspaceId, ownedWorkspaceId),
          limit: 1,
        }),
      ).toEqual([]);
      expect(
        await observer.db.query.workspaces.findFirst({
          where: eq(schema.workspaces.id, ownedWorkspaceId),
        }),
      ).toBeUndefined();
      expect(
        await observer.db.query.user.findFirst({
          where: eq(schema.user.email, ownedEmail),
        }),
      ).toBeUndefined();
      console.info(
        "PROJECT_CREATION_CLEANUP",
        JSON.stringify({ verified: true }),
      );
    } finally {
      await observer.close();
    }
  });
});
