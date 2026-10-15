import { randomBytes } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  DeploymentResourceSchema,
  ProductionResourceSchema,
  type ProjectCreationTemplateKey,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { publicationBytes } from "../../apps/platform/src/deployments/publication.js";
import { BASIC_INITIAL_SHA } from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { verifyNativeBrowser } from "./native-browser.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
const releaseMs = 600_000;
const convergenceMs = 120_000;
function field(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string")
    throw new Error(`PRODUCT: missing ${key}`);
  return result[key];
}

describe("hosted optional database lifecycle", () => {
  it("recovers source-only, enables without provisioning, restores local D1, reuses Live D1 and retains it after DB removal", async () => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    await release.connect();
    const fixture = new OptionalDatabaseFixture(release);
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let phase = "preflight";
    let primary: unknown;
    let creationUnknown = false;
    const failures: unknown[] = [];
    const report = (next: string) => {
      phase = next;
      console.info(
        "OPTIONAL_DATABASE_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    try {
      await release.preflight();
      await fixture.preflight();
      await world.cloudflare.verifyNativeTarget();
      report("OAuth and public creation");
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.workspaceId = (
        await world.postgres.personalWorkspace(oauth.email)
      ).internalId;
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      expect(
        (await client.listTools()).some(
          (tool) => tool.name === "projects.database.enable",
        ),
      ).toBe(true);
      const create = async (
        name: string,
        template?: ProjectCreationTemplateKey,
      ) => {
        creationUnknown = true;
        const resource = ProjectResourceSchema.parse(
          await createDashboardProject(
            config.platformUrl,
            oauth.identity().sessionCookie,
            {
              name: `${name} ${runId}`,
              ...(template ? { template } : {}),
            },
          ),
        );
        const project = {
          id: resource.id,
          internalId: parseId("project", resource.id),
        };
        projects.push(project);
        creationUnknown = false;
        await release.recordProjects(projects.map((p) => p.internalId));
        return { ...project, resource };
      };
      const project = await create("Optional database", "basic");
      world.projectId = project.internalId;
      expect(project.resource.database_enabled).toBe(false);
      const call = (
        name: string,
        args: Record<string, unknown> = {},
        id = project.id,
      ) => client.callTool(name, { project_id: id, ...args });
      const exec = async (argv: string[]) => {
        const result = await call("workspace.exec", { argv });
        expect(result.execution_outcome).toBe("completed");
        expect(result.exit_code).toBe(0);
        return field(result, "stdout").trim();
      };
      const read = async (path: string) =>
        field(await call("workspace.read", { path }), "content");
      const write = (path: string, content: string) =>
        call("workspace.write", { path, content });
      const production = async (id = project.id) =>
        ProductionResourceSchema.parse(
          await call("production.inspect", {}, id),
        );
      const save = async (id = project.id) => {
        await call(
          "workspace.checkpoint",
          { message: `Optional database ${phase} ${runId}` },
          id,
        );
        const desired = (await production(id)).desired;
        if (!desired)
          throw new Error("PRODUCT: explicit save has no release intent");
        return desired;
      };
      const waitRelease = async (
        id: string,
        database: boolean,
        projectId = project.id,
      ) => {
        const inspect = async () =>
          DeploymentResourceSchema.parse(
            await call("deployments.inspect", { deployment_id: id }, projectId),
          );
        await expect
          .poll(async () => (await inspect()).status, {
            timeout: releaseMs,
            interval: 1000,
          })
          .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
        const result = await inspect();
        expect(result.status).toBe("succeeded");
        for (const name of ["database", "migrate"])
          expect(result.steps.find((s) => s.key === name)?.status).toBe(
            database ? "succeeded" : "skipped",
          );
        const candidate = await fixture.candidate(
          parseId("project", projectId),
          parseId("deployment", id),
        );
        expect(candidate.databaseId !== null).toBe(database);
        expect((await production(projectId)).current?.id).toBe(id);
        return result;
      };
      const response = async (
        url: string,
        path = "/api/acceptance",
        method = "GET",
      ) => {
        const signal = AbortSignal.timeout(15_000);
        const result = await fetch(new URL(path, url), {
          method,
          signal,
          redirect: "manual",
        });
        if (!result.ok) {
          await result.body?.cancel();
          return null;
        }
        return JSON.parse(
          new TextDecoder().decode(
            await publicationBytes(result.body, 4096, signal),
          ),
        ) as {
          marker?: string;
          database?: boolean;
          rows?: string[];
          written?: boolean;
        };
      };
      const liveMarker = async (marker: string) => {
        const url = (await production()).production_url;
        if (!url) throw new Error("PRODUCT: Live URL missing");
        await expect
          .poll(async () => (await response(url))?.marker, {
            timeout: convergenceMs,
            interval: 1000,
          })
          .toBe(marker);
        return url;
      };
      report("A: never-DB hydration and Working");
      const ensured = await call("workspace.ensure", {
        start_development_process: true,
      });
      expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
      expect(ensured).toMatchObject({
        workspace: { status: "ready" },
        preview: { status: "unknown" },
      });
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(BASIC_INITIAL_SHA);
      const originalConfig = await read("wrangler.jsonc");
      // Author the observation endpoint on the exact supported Basic source.
      await write(
        "src/server/index.ts",
        `import { Hono } from "hono";
const app = new Hono();
app.get("/health", c => c.json({ status: "ok" }));
app.get("/api/acceptance", c => c.json({ marker: "source-only-v1", database: false }));
export default app;
`,
      );
      const originalServer = await read("src/server/index.ts");
      await verifyNativeBrowser(
        client,
        project.id,
        `
      await page.goto("http://127.0.0.1:5173");
      await browserExpect(
        page.getByRole("heading", {
          name: "Temperature studio",
          exact: true,
        }),
      ).toBeVisible({ timeout: 10_000 });
      const working = new URL(page.url()).origin;
      expect(
        (await page.request.get(\`\${working}/api/acceptance\`)).status(),
      ).toBe(200);
      expect(
        await (await page.request.get(\`\${working}/api/acceptance\`)).json(),
      ).toEqual({ marker: "source-only-v1", database: false });
`,
      );
      report("A: source-only checkpoint and physical recovery");
      const a = await save();
      const sourceOnly = await fixture.checkpoint(project.internalId);
      expect(sourceOnly.checkpoint.snapshotId).toBeNull();
      expect(
        await world.cloudflare.inspectSourceObject(
          project.internalId,
          `development-source/v1/${sourceOnly.source.providerBackupId}.tar.zst`,
        ),
      ).toEqual({ sizeBytes: sourceOnly.source.sizeBytes });
      await write(
        "src/server/index.ts",
        originalServer.replace("source-only-v1", "uncheckpointed"),
      );
      await world.cloudflare.destroyPhysicalState(project.internalId);
      expect(await read("src/server/index.ts")).toBe(originalServer);
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
        sourceOnly.source.gitCommitSha,
      );
      await waitRelease(a.id, false);
      const url = await liveMarker("source-only-v1");
      expect((await response(url))?.database).toBe(false);
      const sourceOnlyLive = await world.browser.newPage();
      await sourceOnlyLive.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await browserExpect(
        sourceOnlyLive.getByRole("heading", {
          name: "Temperature studio",
          exact: true,
        }),
      ).toBeVisible({ timeout: 10_000 });
      await sourceOnlyLive.close();
      await fixture.noDatabase(project.id);
      await world.cloudflare.inspectSnapshotAbsence(project.internalId);

      const page = await world.browser.newPage();
      report("G: real dashboard Settings Off");
      const dashboard = getEnvironmentConfig("development").dashboardUrl;
      const identity = oauth.identity();
      await page.goto(dashboard);
      await page.getByLabel("Email").fill(identity.email);
      await page.getByLabel("Password").fill(identity.password);
      await page.getByRole("button", { name: "Login", exact: true }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      await page.goto(`${dashboard}/projects/${project.id}/settings`);
      await browserExpect(page.getByText("Off", { exact: true })).toBeVisible();
      await browserExpect(
        page.getByRole("button", {
          name: "Enable database",
          exact: true,
        }),
      ).toBeVisible();

      report("B: MCP enable without source/provider effects");
      const beforeEnable = await release.inventory(project.internalId);
      expect(
        ProjectResourceSchema.parse(await call("projects.database.enable"))
          .database_enabled,
      ).toBe(true);
      expect(await read("wrangler.jsonc")).toBe(originalConfig);
      expect(await read("src/server/index.ts")).toBe(originalServer);
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
        sourceOnly.source.gitCommitSha,
      );
      expect((await fixture.checkpoint(project.internalId)).checkpoint.id).toBe(
        sourceOnly.checkpoint.id,
      );
      expect(
        (await release.inventory(project.internalId)).releases
          .map((r) => r.id)
          .sort(),
      ).toEqual(beforeEnable.releases.map((r) => r.id).sort());
      await fixture.noDatabase(project.id);
      await world.cloudflare.inspectSnapshotAbsence(project.internalId);
      await page.reload();
      await browserExpect(page.getByText("On", { exact: true })).toBeVisible();
      await browserExpect(
        page.getByRole("button", {
          name: "Enable database",
          exact: true,
        }),
      ).toHaveCount(0);
      const b = await save();
      expect(
        (await fixture.checkpoint(project.internalId)).checkpoint.snapshotId,
      ).toBeNull();
      await waitRelease(b.id, false);
      await fixture.noDatabase(project.id);
      await world.cloudflare.inspectSnapshotAbsence(project.internalId);

      report("C: ordinary source adds DB, migration and API");
      const dbConfig = JSON.parse(originalConfig);
      dbConfig.d1_databases = [
        {
          binding: "DB",
          database_name: "vibeeasy-local",
          database_id: "00000000-0000-0000-0000-000000000000",
          remote: false,
          migrations_dir: "migrations",
        },
      ];
      await write(
        "migrations/0000_acceptance.sql",
        "CREATE TABLE records (value TEXT NOT NULL);\n",
      );
      const server = `import { Hono } from "hono";
                      const app = new Hono<{ Bindings: { DB: D1Database } }>();
                      app.get('/health', c => c.json({ status: 'ok' }));
                      app.get('/api/hello', c => c.json({ message: 'Hello from VibeEasy' }));
                      app.get('/api/acceptance', async c => {
                        const result = await c.env.DB.prepare('SELECT value FROM records ORDER BY rowid LIMIT 10').all<{value:string}>();
                        return c.json({ marker: 'db-v1', rows: result.results.map(row => row.value) });
                      });
                      app.post('/api/acceptance', async c => {
                        await c.env.DB.prepare('INSERT INTO records(value) VALUES (?)').bind(${JSON.stringify(`PRODUCTION_${runId}`)}).run();
                        return c.json({ written: true });
                      });
                      export default app;\n`;
      await write("src/server/index.ts", server);
      await write("wrangler.jsonc", `${JSON.stringify(dbConfig, null, 2)}\n`);
      await call("workspace.ensure", { start_development_process: true });
      await exec([
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to=/workspace/.vibeeasy/d1",
        `--command=INSERT INTO records(value) VALUES ('DEVELOPMENT_${runId}')`,
      ]);
      const c = await save();
      const paired = await world.postgres.currentDevelopmentCheckpoint(
        project.internalId,
      );
      expect(paired.checkpoint.snapshotId).not.toBeNull();
      expect(
        await world.cloudflare.inspectSnapshot(
          project.internalId,
          paired.snapshot.objectKey,
          `DEVELOPMENT_${runId}`,
        ),
      ).toEqual({
        sha256: paired.snapshot.sha256,
        sizeBytes: paired.snapshot.sizeBytes,
        markerFound: true,
      });
      await world.cloudflare.destroyPhysicalState(project.internalId);
      expect(await read("src/server/index.ts")).toBe(server);
      await call("workspace.ensure", { start_development_process: true });
      const recovered = await exec([
        "curl",
        "--fail",
        "--silent",
        "--max-time",
        "10",
        "http://127.0.0.1:5173/api/acceptance",
      ]);
      expect(JSON.parse(recovered).rows).toEqual([`DEVELOPMENT_${runId}`]);

      report("D: lazy first Live D1 and data separation");
      await waitRelease(c.id, true);
      await liveMarker("db-v1");
      const first = await release.inventory(project.internalId);
      expect(first.databases).toHaveLength(1);
      const database = first.databases[0];
      if (!database?.providerId)
        throw new Error("PROVIDER_ASSERTION: persistent D1 identity missing");
      expect((await response(url))?.rows).toEqual([]);
      expect((await response(url, "/api/acceptance", "POST"))?.written).toBe(
        true,
      );
      expect((await response(url))?.rows).toEqual([`PRODUCTION_${runId}`]);

      report("E: code-only release reuses exact Live D1");
      await write("src/server/index.ts", server.replace("db-v1", "db-v2"));
      const d = await save();
      await waitRelease(d.id, true);
      await liveMarker("db-v2");
      expect(
        (await release.inventory(project.internalId)).databases[0]?.providerId,
      ).toBe(database.providerId);
      expect((await response(url))?.rows).toEqual([`PRODUCTION_${runId}`]);

      report("F: later DB-less release retains D1 and capability");
      await write("wrangler.jsonc", originalConfig);
      await write(
        "src/server/index.ts",
        originalServer.replace("source-only-v1", "source-only-v2"),
      );
      await exec(["rm", "-rf", "--", "migrations"]);
      const e = await save();
      expect(
        (await fixture.checkpoint(project.internalId)).checkpoint.snapshotId,
      ).toBeNull();
      await waitRelease(e.id, false);
      await liveMarker("source-only-v2");
      expect((await response(url))?.database).toBe(false);
      expect(
        ProjectResourceSchema.parse(await call("projects.inspect"))
          .database_enabled,
      ).toBe(true);
      expect(
        (await release.inventory(project.internalId)).databases[0]?.providerId,
      ).toBe(database.providerId);
      const retained = (await release.request(
        `/d1/database/${database.providerId}`,
      )) as { uuid?: string } | null;
      expect(retained?.uuid).toBe(database.providerId);

      console.info(
        "OPTIONAL_DATABASE_ACCEPTANCE",
        JSON.stringify({
          runId,
          projectId: project.id,
          passed: true,
        }),
      );
    } catch (error) {
      primary = error;
      // Only synthetic assertions and semantic phase evidence are emitted. Raw
      // provider/SQL/SDK errors may contain credentials/source and stay withheld.
      console.error(
        "OPTIONAL_DATABASE_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
        }),
      );
    } finally {
      failures.push(
        ...(await cleanupAcceptance(
          world,
          release,
          projects,
          creationUnknown,
          fixture,
        )),
      );
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "CLEANUP: retained unresolved ownership",
      );
    if (primary) {
      if (primary instanceof Error && primary.name === "AssertionError")
        throw primary;
      throw new Error(
        `OPTIONAL_DATABASE: failed at ${phase}; external details withheld`,
      );
    }
  });
});
