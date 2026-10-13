import { randomBytes } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import {
  DeploymentResourceSchema,
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  GAME_INITIAL_SHA,
  GAME_SOURCE_REF,
  GAME_VERSION_ID,
  templateSource,
} from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { observeGame, play, start, state } from "./game-browser.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
function field(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string")
    throw new Error(`PRODUCT: missing ${key}`);
  return result[key];
}

describe("hosted immutable Game starter", () => {
  it("serves Working/HMR, recovers its source-only checkpoint and releases Live without D1", async () => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    // Reuse read-only source/checkpoint/candidate/D1 assertions; no temporary catalog.
    const inspection = new OptionalDatabaseFixture(release);
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let phase = "preflight";
    let primary: unknown;
    let creationUnknown = false;
    const report = (next: string) => {
      phase = next;
      console.info(
        "GAME_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    let failures: unknown[] = [];
    try {
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      const catalog = await release.db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, "game"),
      });
      const version = await release.db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.id, GAME_VERSION_ID),
      });
      expect(catalog?.activeVersionId).toBe(GAME_VERSION_ID);
      expect(version).toMatchObject({
        templateKey: "game",
        sourceRef: GAME_SOURCE_REF,
        databaseEnabled: false,
        accountsEnabled: false,
      });
      report("public OAuth and Game creation");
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
      creationUnknown = true;
      const resource = ProjectResourceSchema.parse(
        await createDashboardProject(
          config.platformUrl,
          oauth.identity().sessionCookie,
          {
            name: `Game ${runId}`,
            template: "game",
          },
        ),
      );
      const project = {
        id: resource.id,
        internalId: parseId("project", resource.id),
      };
      projects.push(project);
      creationUnknown = false;
      world.projectId = project.internalId;
      await release.recordProjects([project.internalId]);
      expect(resource.database_enabled).toBe(false);
      expect(resource).not.toHaveProperty("template_version_id");
      expect(resource).not.toHaveProperty("source_ref");
      const selected = await release.db.query.projects.findFirst({
        where: eq(schema.projects.id, project.internalId),
      });
      expect(selected?.templateVersionId).toBe(GAME_VERSION_ID);
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      const exec = async (argv: string[]) => {
        const result = await call("workspace.exec", { argv });
        expect(result.execution_outcome).toBe("completed");
        expect(result.exit_code).toBe(0);
        expect(result.truncated).not.toBe(true);
        return field(result, "stdout").trim();
      };
      const read = async (path: string) =>
        field(await call("workspace.read", { path }), "content");
      const production = async () =>
        ProductionResourceSchema.parse(await call("production.inspect"));
      report("exact hydration, frozen install and check");
      const ensured = await call("workspace.ensure", {
        start_development_process: true,
      });
      expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
      expect(ensured).toMatchObject({
        workspace: { status: "ready" },
        preview: { status: "unknown" },
      });
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(GAME_INITIAL_SHA);
      const files = templateSource(GAME_VERSION_ID, GAME_SOURCE_REF).files;
      // Compare every retained line through bounded public reads, including the lockfile.
      for (const [path, content] of Object.entries(files)) {
        const lines = content.split("\n");
        for (let offset = 0; offset < lines.length; offset += 500) {
          const result = await call("workspace.read", {
            path,
            start_line: offset + 1,
          });
          expect(result.total_lines).toBe(lines.length);
          expect(result.end_line).toBe(Math.min(offset + 500, lines.length));
          expect(field(result, "content")).toBe(
            lines.slice(offset, offset + 500).join("\n"),
          );
        }
      }
      await exec(["pnpm", "install", "--frozen-lockfile"]);
      await exec(["pnpm", "check"]);
      expect(await exec(["git", "status", "--porcelain"])).toBe("");
      expect(await exec(["test", "!", "-e", "migrations"])).toBe("");
      // Miniflare's explorer creates namespace metadata without a D1 binding.
      // Reuse the native no-D1 proof: no actual database/WAL/SHM files.
      expect(
        await exec([
          "sh",
          "-c",
          'if test -d "$1"; then find "$1" -type f -name "*.sqlite*" ! -name "metadata.sqlite" ! -name "metadata.sqlite-wal" ! -name "metadata.sqlite-shm" -print -quit; fi',
          "fixture",
          "/workspace/.vibeeasy/d1/v3/d1",
        ]),
      ).toBe("");
      expect(JSON.parse(await read("wrangler.jsonc"))).not.toHaveProperty(
        "d1_databases",
      );
      expect(await read("AGENTS.md")).toContain("projects.database.enable");
      expect(await read("README.md")).toContain("docs/database.md");
      expect(
        ProjectResourceSchema.parse(await call("projects.inspect"))
          .database_enabled,
      ).toBe(false);
      report("Working UI/API and real HMR");
      const page = await world.browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.name));
      await observeGame(page);
      await world.dashboardPreview.navigate(
        page,
        oauth.identity(),
        project.id,
        {
          waitUntil: "domcontentloaded",
          timeout: 30_000,
        },
      );
      await play(page);
      expect(
        await (
          await page.request.get(`${new URL(page.url()).origin}/health`)
        ).json(),
      ).toEqual({ status: "ok" });
      const original = await read("src/game/create-game.ts");
      const marker = `Ready ${runId}. Choose Start to play.`;
      const oldText = "Ready. Choose Start to play.";
      const edited = original.replace(oldText, marker);
      const browserMarker = await page.evaluate(() => {
        const value = crypto.randomUUID();
        Object.assign(globalThis, { gameHmrMarker: value });
        return value;
      });
      await call("workspace.edit", {
        path: "src/game/create-game.ts",
        old_text: oldText,
        new_text: marker,
      });
      await browserExpect(page.locator("#status")).toHaveText(marker, {
        timeout: 60_000,
      });
      await browserExpect(page.locator("#game canvas")).toHaveCount(1);
      expect(
        await page.evaluate(
          () =>
            (globalThis as typeof globalThis & { gameHmrMarker?: string })
              .gameHmrMarker,
        ),
      ).toBe(browserMarker);
      expect(
        await page.evaluate(() => ({
          count: observedGames.length,
          old: observedGames.slice(0, -1).map((game) => ({
            attached: game.canvas?.isConnected ?? false,
            running: game.loop.running,
            events: game.events.eventNames().length,
          })),
        })),
      ).toEqual({
        count: 2,
        old: [{ attached: false, running: false, events: 0 }],
      });
      await start(page);
      await page.locator("#pause").click();
      await browserExpect(page.locator("#pause")).toHaveText("Resume");
      await page.locator("#pause").click();
      await browserExpect(page.locator("#pause")).toHaveText("Pause");
      expect(errors).toEqual([]);
      report("source-only checkpoint and physical replacement");
      await call("workspace.checkpoint", {
        message: `Game acceptance ${runId}`,
      });
      const desired = (await production()).desired;
      if (!desired)
        throw new Error("PRODUCT: checkpoint has no release intent");
      const checkpoint = await inspection.checkpoint(project.internalId);
      expect(checkpoint.checkpoint.snapshotId).toBeNull();
      expect(
        await world.cloudflare.inspectSourceObject(
          project.internalId,
          `development-source/v1/${checkpoint.source.providerBackupId}.tar.zst`,
        ),
      ).toEqual({ sizeBytes: checkpoint.source.sizeBytes });
      await call("workspace.edit", {
        path: "src/game/create-game.ts",
        old_text: marker,
        new_text: `Unsaved ${runId}`,
      });
      await world.cloudflare.destroyPhysicalState(project.internalId);
      expect(await read("src/game/create-game.ts")).toBe(edited);
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
        checkpoint.source.gitCommitSha,
      );
      const recovered = await call("workspace.ensure", {
        start_development_process: true,
      });
      expect(Object.hasOwn(recovered ?? {}, "preview_url")).toBe(false);
      expect(recovered).toMatchObject({
        workspace: { status: "ready" },
        preview: { status: "unknown" },
      });
      await world.dashboardPreview.navigate(
        page,
        oauth.identity(),
        project.id,
        {
          waitUntil: "domcontentloaded",
          timeout: 30_000,
        },
      );
      await browserExpect(page.locator("#status")).toHaveText(marker);
      await start(page);
      await page.keyboard.down("ArrowRight");
      await browserExpect(page.locator("#status")).toHaveText(
        "Collect the gold stars. Dodge the pink sentries.",
      );
      await browserExpect
        .poll(async () => (await state(page)).x)
        .toBeGreaterThan(325);
      await page.keyboard.up("ArrowRight");
      expect(
        await (
          await page.request.get(`${new URL(page.url()).origin}/health`)
        ).json(),
      ).toEqual({ status: "ok" });
      report("Live release and no-D1 provider proof");
      const inspect = async () =>
        DeploymentResourceSchema.parse(
          await call("deployments.inspect", { deployment_id: desired.id }),
        );
      await expect
        .poll(async () => (await inspect()).status, {
          timeout: 600_000,
          interval: 1000,
        })
        .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
      const deployment = await inspect();
      expect(deployment.status).toBe("succeeded");
      for (const key of ["build", "publish", "health", "activate"])
        expect(deployment.steps.find((step) => step.key === key)?.status).toBe(
          "succeeded",
        );
      for (const key of ["database", "migrate"])
        expect(deployment.steps.find((step) => step.key === key)?.status).toBe(
          "skipped",
        );
      expect((await production()).current?.id).toBe(desired.id);
      expect(
        (
          await inspection.candidate(
            project.internalId,
            parseId("deployment", desired.id),
          )
        ).databaseId,
      ).toBeNull();
      await inspection.noDatabase(project.id);
      await world.cloudflare.inspectSnapshotAbsence(project.internalId);
      const url = (await production()).production_url;
      if (!url) throw new Error("PRODUCT: Live URL missing");
      const live = await world.browser.newPage();
      live.on("pageerror", (error) => errors.push(error.name));
      const liveScripts = await observeGame(live);
      await expect
        .poll(
          async () => {
            await live.goto(url, {
              waitUntil: "domcontentloaded",
              timeout: 30_000,
            });
            return live
              .getByRole("heading", { name: "Star Run", exact: true })
              .count();
          },
          { timeout: 120_000, interval: 1000 },
        )
        .toBe(1);
      await play(live);
      expect(await (await live.request.get(`${url}/health`)).json()).toEqual({
        status: "ok",
      });
      expect(errors).toEqual([]);
      const assets = await release.db.query.deploymentBuildArtifacts.findFirst({
        where: eq(
          schema.deploymentBuildArtifacts.deploymentId,
          parseId("deployment", desired.id),
        ),
      });
      expect(assets).toBeDefined();
      // Actual publisher quota validation succeeded; record practical bytes, no scores.
      const resourceCount = await live.evaluate(
        () => performance.getEntriesByType("resource").length,
      );
      await live.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      expect(
        await live.evaluate(
          () => performance.getEntriesByType("resource").length,
        ),
      ).toBe(resourceCount);
      expect(liveScripts.length).toBeGreaterThan(0);

      console.info(
        "GAME_ACCEPTANCE",
        JSON.stringify({
          runId,
          projectId: project.id,
          deploymentId: desired.id,
          sourceRef: GAME_SOURCE_REF,
          initialSha: GAME_INITIAL_SHA,
          checkpointSha: checkpoint.source.gitCommitSha,
          artifactBytes: assets?.sizeBytes,
          liveScripts,
          passed: true,
        }),
      );
    } catch (error) {
      primary = error;
      console.error(
        "GAME_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
        }),
      );
    } finally {
      failures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
    }
    if (failures.length)
      throw new AggregateError(
        [...(primary ? [primary] : []), ...failures],
        "CLEANUP: retained unresolved ownership",
      );
    if (primary instanceof Error && primary.name === "AssertionError")
      throw primary;
    if (primary)
      throw new Error(`GAME: failed at ${phase}; external details withheld`);
  });
});
