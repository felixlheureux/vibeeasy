import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  formatProjectId,
  ProjectCreationCatalogSchema,
  ProjectResourceSchema,
  parseProjectId,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { ToolResponseLoss } from "./response-loss.js";

const config = cloudTestConfig();
const dashboardUrl = getEnvironmentConfig("development").dashboardUrl;
if (config.platformUrl !== getEnvironmentConfig("development").platformUrl)
  throw new Error("PREFLIGHT: agent creation targets development only");

function verifyCleanup(errors: unknown[], primary: unknown) {
  if (errors.length)
    throw new AggregateError(
      primary === undefined ? errors : [primary, ...errors],
      "CLEANUP: agent creation ownership remains unresolved",
    );
}

describe("hosted included agent Project creation", () => {
  it("converges concurrent and lost-response creation, enforces retained quota and develops the selected Project without release", async () => {
    const observer = new ProductionReleaseFixture(config);
    const database = new OptionalDatabaseFixture(observer);
    const world = new CloudAcceptanceWorld(config);
    let primary: unknown;
    const rows = () => {
      if (!world.workspaceId)
        throw new Error("FIXTURE: owned Workspace not recorded");
      return observer.db.query.projects.findMany({
        where: eq(schema.projects.workspaceId, world.workspaceId),
        limit: 6,
      });
    };
    const noEffects = async (id: string) => {
      expect(await world.postgres.developmentCheckpointCount(id)).toBe(0);
      const inventory = await observer.inventory(id);
      expect(
        Object.values(inventory).every((items) => items.length === 0),
      ).toBe(true);
      const runtime = await world.cloudflare.inspectDiagnostics(id);
      expect(runtime.error).toBeUndefined();
      expect(runtime.matchedInstance).toBeUndefined();
      await database.noDatabase(formatProjectId(id));
    };
    try {
      await world.cloudflare.verifyNativeTarget();
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        world.runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.workspaceId = (
        await world.postgres.personalWorkspace(oauth.email)
      ).internalId;
      const loss = new ToolResponseLoss();
      world.client = await CloudMcpClient.authorize(
        config.platformUrl,
        oauth,
        loss.fetch,
      );
      const client = world.client;
      const names = (await client.listTools()).map((tool) => tool.name);
      expect(names).toEqual(
        expect.arrayContaining([
          "projects.catalog",
          "projects.create",
          "projects.database.enable",
        ]),
      );
      expect(
        names.some((name) => /purchase|checkout|upgrade|billing/.test(name)),
      ).toBe(false);
      expect(client.instructions()).toContain(
        "Connection, brainstorming and continuation never authorize creation/reopen",
      );
      const result = await client.callToolResult("projects.catalog", {});
      const catalog = ProjectCreationCatalogSchema.parse(
        result.structuredContent,
      );
      expect(catalog.templates.map((entry) => entry.key).sort()).toEqual([
        "app",
        "basic",
        "game",
        "website",
      ]);
      const text = result.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      for (const entry of catalog.templates) {
        expect(entry.inclusion).toBe("included");
        expect(entry.availability?.available).toBe(true);
        expect(text).toContain(`key: ${entry.key}`);
      }
      expect(await rows()).toEqual([]);
      const input = {
        name: `Agent reading list ${world.runId}`,
        template: "basic",
        database_enabled: false,
        description: "Build a new shared reading list with tags.",
      };
      // The explicit new-app request is scripted; this is protocol evidence,
      // not a claim about an inference model or a named assistant host.
      const pair = await Promise.all([
        client.callTool("projects.create", input),
        client.callTool("projects.create", input),
      ]);
      const created = ProjectResourceSchema.parse(pair[0]);
      expect(ProjectResourceSchema.parse(pair[1])).toEqual(created);
      expect(created.database_enabled).toBe(false);
      expect(created.description).toBe(input.description);
      world.projectId = parseProjectId(created.id);
      expect(await rows()).toHaveLength(1);
      await noEffects(world.projectId);

      const lostInput = {
        ...input,
        name: `Lost acknowledgement ${world.runId}`,
      };
      loss.arm("projects.create");
      await expect(
        client.callTool("projects.create", lostInput),
      ).rejects.toThrow("acceptance_response_lost");
      expect(loss.requests).toBe(1);
      const found = await client.callTool("projects.search", {
        query: lostInput.name,
      });
      const recovered = (found.projects as unknown[]).map((value) =>
        ProjectResourceSchema.parse(value),
      );
      expect(recovered).toHaveLength(1);
      expect(
        ProjectResourceSchema.parse(
          await client.callTool("projects.create", lostInput),
        ).id,
      ).toBe(recovered[0]?.id);
      expect(await rows()).toHaveLength(2);

      for (const template of ["app", "website", "game"]) {
        const entry = catalog.templates.find((item) => item.key === template);
        if (!entry) throw new Error("PRODUCT: published starter missing");
        const resource = ProjectResourceSchema.parse(
          await client.callTool("projects.create", {
            name: `Agent ${template} ${world.runId}`,
            template,
            database_enabled: entry.database.default_enabled,
          }),
        );
        expect(resource.database_enabled).toBe(entry.database.default_enabled);
      }
      expect(await rows()).toHaveLength(5);
      for (const row of await rows()) {
        const version =
          await observer.db.query.projectTemplateVersions.findFirst({
            where: eq(schema.projectTemplateVersions.id, row.templateVersionId),
          });
        expect(version?.templateKey).toBe(
          row.id === world.projectId || row.name === lostInput.name
            ? "basic"
            : row.name.split(" ")[1],
        );
        expect(row.currentDevelopmentCheckpointId).toBeNull();
        expect(row.desiredDeploymentId).toBeNull();
        expect(row.activeDeploymentId).toBeNull();
        await noEffects(row.id);
      }
      await client.callTool("projects.archive", {
        project_id: recovered[0]?.id,
      });
      await expect(
        client.callTool("projects.create", {
          ...input,
          name: `Over quota ${world.runId}`,
        }),
      ).rejects.toThrow("project.quota_exceeded");
      expect(
        ProjectResourceSchema.parse(
          await client.callTool("projects.create", input),
        ).id,
      ).toBe(created.id);
      await expect(
        client.callTool("projects.create", {
          ...input,
          name: `Fake payment ${world.runId}`,
          payment_approved: true,
        }),
      ).rejects.toThrow();
      expect(await rows()).toHaveLength(5);

      const selection = { project_id: created.id };
      expect(
        WorkspaceStateSchema.parse(
          await client.callTool("workspace.status", selection),
        ).workspace.status,
      ).toBe("cold");
      const enabled = ProjectResourceSchema.parse(
        await client.callTool("projects.database.enable", selection),
      );
      expect(enabled.database_enabled).toBe(true);
      expect(
        ProjectResourceSchema.parse(
          await client.callTool("projects.database.enable", selection),
        ),
      ).toEqual(enabled);
      await noEffects(world.projectId);
      const read = await client.callTool("workspace.read", {
        ...selection,
        path: "README.md",
      });
      expect(read.content).toContain("Basic");
      const recipe = await client.callTool("workspace.read", {
        ...selection,
        path: "docs/database.md",
      });
      expect(recipe.content).toContain("projects.database.enable");
      await client.callTool("workspace.write", {
        ...selection,
        path: "PROJECT.md",
        content: "# Reading list\n\nBuild a shared reading list with tags.\n",
      });
      expect(
        (
          await client.callTool("workspace.exec", {
            ...selection,
            argv: ["git", "status", "--short"],
          })
        ).exit_code,
      ).toBe(0);
      const ensured = await client.callToolResult("workspace.ensure", {
        ...selection,
        start_development_process: true,
      });
      expect(ensured.structuredContent).toMatchObject({
        development_process: { status: "running" },
        preview: { status: "unknown" },
      });
      expect(JSON.stringify(ensured)).not.toContain("preview_url");

      const page = await world.browser.newPage();
      page.setDefaultTimeout(30_000);
      await page.goto(dashboardUrl);
      await page.getByLabel("Email").fill(oauth.email);
      await page.getByLabel("Password").fill(oauth.password);
      await page.getByLabel("Password").press("Enter");
      await page.getByRole("link", { name: created.name, exact: true }).click();
      await browserExpect(
        page
          .frameLocator("iframe")
          .getByRole("heading", { name: "Temperature studio" }),
      ).toBeVisible();
      await client.callTool("workspace.edit", {
        ...selection,
        path: "src/client/App.tsx",
        old_text: "Temperature studio",
        new_text: "Reading list prototype",
      });
      await browserExpect(
        page
          .frameLocator("iframe")
          .getByRole("heading", { name: "Reading list prototype" }),
      ).toBeVisible();
      expect(
        await world.postgres.developmentCheckpointCount(world.projectId),
      ).toBe(0);
      await database.noDatabase(created.id);
      const fresh = await CloudMcpClient.connect(
        config.platformUrl,
        oauth.identity().accessToken,
      );
      try {
        expect(
          ProjectResourceSchema.parse(
            await fresh.callTool("projects.inspect", selection),
          ).id,
        ).toBe(created.id);
        expect(
          (
            await fresh.callTool("workspace.read", {
              ...selection,
              path: "PROJECT.md",
            })
          ).content,
        ).toContain("shared reading list with tags");
      } finally {
        await fresh.close();
      }
      await page.close();
    } catch (error) {
      primary = error;
      throw error;
    } finally {
      // Query exact identity-owned rows even after an acknowledgement is lost.
      // Only the selected Project can own compute; retain metadata on unknown cleanup.
      try {
        const cleanupErrors: unknown[] = [];
        try {
          if (world.workspaceId) {
            for (const row of await rows()) {
              if (row.id === world.projectId) continue;
              await noEffects(row.id);
              await world.postgres.cleanup({ projectId: row.id });
            }
          }
        } catch (error) {
          cleanupErrors.push(error);
          // Keep the parent identity/Workspace when any child remains unresolved.
          // World teardown must still close clients/browser and selected compute.
          console.info(
            "AGENT_CREATION_CLEANUP_PENDING",
            JSON.stringify({
              runId: world.runId,
              workspaceId: world.workspaceId,
            }),
          );
          world.workspaceId = undefined;
          world.userEmail = undefined;
        }
        try {
          await world.dispose(primary);
        } catch (error) {
          cleanupErrors.push(error);
        }
        verifyCleanup(cleanupErrors, primary);
        if (world.workspaceId) expect(await rows()).toEqual([]);
        if (world.userEmail)
          expect(
            await observer.db.query.user.findFirst({
              where: eq(schema.user.email, world.userEmail),
            }),
          ).toBeUndefined();
        console.info(
          "AGENT_CREATION_CLEANUP",
          JSON.stringify({ runId: world.runId, verified: true }),
        );
      } finally {
        await observer.close();
      }
    }
  });
});
