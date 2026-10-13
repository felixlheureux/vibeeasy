import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import { expect as browserExpect } from "@playwright/test";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  DeploymentResourceSchema,
  NATIVE_VERIFICATION_EXAMPLE,
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { buildPayload } from "../../apps/platform/src/deployments/build-artifact.js";
import {
  BASIC_INITIAL_SHA,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
  templateSource,
} from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, redactSecrets } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { verifyNativeScript } from "./native-verification.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { SourceControlFixture } from "./providers/source-control.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
function field(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string")
    throw new Error(`PRODUCT: missing ${key}`);
  return result[key];
}

describe("hosted immutable Basic starter", () => {
  it("serves Working/HMR, recovers its source-only checkpoint and releases Live without D1", async () => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    const control = new SourceControlFixture(
      release,
      config.cloudflare.platformServiceName,
    );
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
    const privateValues: string[] = [
      config.databaseUrl,
      config.cloudflare.apiToken,
    ];
    let creationUnknown = false;
    const report = (next: string) => {
      phase = next;
      console.info(
        "BASIC_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    let failures: unknown[] = [];
    try {
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      const catalog = await release.db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, "basic"),
      });
      const version = await release.db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.id, BASIC_VERSION_ID),
      });
      expect(catalog?.activeVersionId).toBe(BASIC_VERSION_ID);
      expect(version).toMatchObject({
        templateKey: "basic",
        sourceRef: BASIC_SOURCE_REF,
        databaseEnabled: false,
        accountsEnabled: false,
      });
      report("public OAuth and Basic creation");
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      privateValues.push(
        oauth.identity().password,
        oauth.identity().sessionCookie,
        oauth.identity().accessToken,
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
            name: `Basic ${runId}`,
            template: "basic",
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
      await control.create(project.internalId, runId, world.cloudflare);
      expect(resource.database_enabled).toBe(false);
      expect(resource).not.toHaveProperty("template_version_id");
      expect(resource).not.toHaveProperty("source_ref");
      const selected = await release.db.query.projects.findFirst({
        where: eq(schema.projects.id, project.internalId),
      });
      expect(selected?.templateVersionId).toBe(BASIC_VERSION_ID);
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
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(BASIC_INITIAL_SHA);
      const files = templateSource(BASIC_VERSION_ID, BASIC_SOURCE_REF).files;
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
      await world.dashboardPreview.navigate(
        page,
        oauth.identity(),
        project.id,
        {
          waitUntil: "domcontentloaded",
          timeout: 30_000,
        },
      );
      await browserExpect(
        page.getByRole("heading", {
          name: "Temperature studio",
          exact: true,
        }),
      ).toBeVisible();
      await page.getByLabel("Temperature", { exact: true }).fill("100");
      await browserExpect(
        page.getByRole("status", { name: "Converted temperature" }),
      ).toHaveText("212 °F");
      const working = new URL(page.url()).origin;
      expect(
        await (await page.request.get(`${working}/health`)).json(),
      ).toEqual({ status: "ok" });
      expect(
        await (
          await page.request.get(
            `${working}/api/convert?value=100&from=celsius`,
          )
        ).json(),
      ).toEqual({ value: 212, unit: "fahrenheit" });
      const browserMarker = await page.evaluate(() => {
        const marker = crypto.randomUUID();
        Object.assign(globalThis, { basicHmrMarker: marker });
        return marker;
      });
      const original = await read("src/client/App.tsx");
      const heading = `Basic saved ${runId}`;
      const edited = original.replace("Temperature studio", heading);
      await call("workspace.edit", {
        path: "src/client/App.tsx",
        old_text: "Temperature studio",
        new_text: heading,
      });
      await browserExpect(
        page.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible({ timeout: 60_000 });
      expect(
        await page.evaluate(
          () =>
            (globalThis as typeof globalThis & { basicHmrMarker?: string })
              .basicHmrMarker,
        ),
      ).toBe(browserMarker);
      report("source-only checkpoint and physical replacement");
      let verificationPath = "";
      const script = NATIVE_VERIFICATION_EXAMPLE.replace(
        "await p.getByRole('button',{name:'Act',exact:true}).click();\nawait p.getByRole('button',{name:'Clicked',exact:true}).waitFor();",
        "await p.getByLabel('Temperature',{exact:true}).fill('100');\neq(await p.getByRole('status',{name:'Converted temperature'}).textContent(),'212 °F');",
      );
      await verifyNativeScript(client, project.id, script, async (path) => {
        verificationPath = path;
        await call("workspace.checkpoint", {
          message: `Basic acceptance ${runId}`,
        });
        const saved = await inspection.checkpoint(project.internalId);
        const archive = await world.cloudflare.copySourceObject(
          project.internalId,
          `development-source/v1/${saved.source.providerBackupId}.tar.zst`,
        );
        const tar = zstdDecompressSync(archive, {
          maxOutputLength:
            DEFAULT_QUOTA_POLICY.workspace.maxExpandedSourceArchiveBytes,
        });
        const absent = execFileSync(
          "python3",
          [
            "-c",
            `import io,sys,tarfile
with tarfile.open(fileobj=io.BytesIO(sys.stdin.buffer.read()),mode='r:') as t:
 assert all('verification/' not in m.name and not m.name.endswith('result.png') and '/profile/' not in m.name for m in t.getmembers())
print('ephemeral verification excluded')`,
          ],
          { input: tar, encoding: "utf8", maxBuffer: 4096 },
        );
        expect(absent.trim()).toBe("ephemeral verification excluded");
        // Verified idle retirement covers this exact saved tree. An operator reset
        // carries sticky loss risk and cannot stand in for clean cold recovery.
        await page.close();
        await expect
          .poll(
            async () =>
              (await world.cloudflare.sourceControl("inspect")).compute.status,
            {
              timeout:
                DEFAULT_RUNTIME_CONFIG.maintenance.idleRetirementDelayMs +
                DEFAULT_RUNTIME_CONFIG.operations.checkpointTimeoutMs,
              interval: 1000,
            },
          )
          .toBe("cold");
        expect(
          (await world.cloudflare.sourceControl("inspect")).destruction,
        ).toMatchObject({
          purpose: "idle_retirement",
          continuity: "verified_retirement",
          continuityRisk: false,
        });
        expect(await read("src/client/App.tsx")).toBe(edited);
        await expect(call("workspace.read_image", { path })).rejects.toThrow(
          "workspace.file_not_found",
        );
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
      const recoveredPage = await world.browser.newPage();
      await world.dashboardPreview.navigate(
        recoveredPage,
        oauth.identity(),
        project.id,
        {
          waitUntil: "domcontentloaded",
          timeout: 30_000,
        },
      );
      await browserExpect(
        recoveredPage.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible();
      expect(
        await (
          await recoveredPage.request.get(
            `${new URL(recoveredPage.url()).origin}/health`,
          )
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
      const artifacts = (await release.inventory(project.internalId)).artifacts;
      expect(artifacts).toHaveLength(1);
      const artifact = artifacts[0];
      if (!artifact) throw new Error("PRODUCT: build artifact absent");
      const payload = buildPayload(
        JSON.parse(
          new TextDecoder().decode(
            await world.cloudflare.copyBuildArtifact(artifact.objectKey),
          ),
        ),
        DEFAULT_QUOTA_POLICY.deployments,
      );
      expect(
        [...payload.assets, ...payload.modules].some(
          (file) =>
            file.path.includes(verificationPath) ||
            file.path.endsWith("result.png") ||
            file.path.includes("/profile/"),
        ),
      ).toBe(false);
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
      await expect
        .poll(
          async () => {
            await live.goto(url, {
              waitUntil: "domcontentloaded",
              timeout: 30_000,
            });
            return live
              .getByRole("heading", { name: heading, exact: true })
              .count();
          },
          { timeout: 120_000, interval: 1000 },
        )
        .toBe(1);
      await live.getByLabel("Temperature", { exact: true }).fill("0");
      await browserExpect(
        live.getByRole("status", { name: "Converted temperature" }),
      ).toHaveText("32 °F");
      expect(await (await live.request.get(`${url}/health`)).json()).toEqual({
        status: "ok",
      });
      expect(
        await (
          await live.request.get(`${url}/api/convert?value=0&from=celsius`)
        ).json(),
      ).toEqual({ value: 32, unit: "fahrenheit" });
      report("uncheckpointed physical loss stays fenced");
      await call("workspace.edit", {
        path: "src/client/App.tsx",
        old_text: heading,
        new_text: `Unsaved ${runId}`,
      });
      expect(await read("src/client/App.tsx")).toBe(
        edited.replace(heading, `Unsaved ${runId}`),
      );
      await world.cloudflare.destroyPhysicalState(project.internalId);
      await expect(read("src/client/App.tsx")).rejects.toThrow(
        "workspace.source_continuity_unknown",
      );
      expect(
        (await inspection.checkpoint(project.internalId)).checkpoint.id,
      ).toBe(checkpoint.checkpoint.id);
      expect(
        (await world.cloudflare.sourceControl("inspect")).destruction,
      ).toMatchObject({ purpose: "owned_test_reset", continuityRisk: true });
      await live.reload({ waitUntil: "domcontentloaded" });
      await browserExpect(
        live.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible();
      console.info(
        "BASIC_ACCEPTANCE",
        JSON.stringify({
          runId,
          projectId: project.id,
          deploymentId: desired.id,
          sourceRef: BASIC_SOURCE_REF,
          initialSha: BASIC_INITIAL_SHA,
          checkpointSha: checkpoint.source.gitCommitSha,
          passed: true,
        }),
      );
    } catch (error) {
      primary = error;
      console.error(
        "BASIC_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
          message: redactSecrets(
            error instanceof Error ? error.message : String(error),
            privateValues,
          ),
          causes:
            error instanceof AggregateError
              ? error.errors.map((cause) =>
                  redactSecrets(
                    cause instanceof Error ? cause.message : String(cause),
                    privateValues,
                  ),
                )
              : undefined,
        }),
      );
    } finally {
      let controlFailure: unknown;
      try {
        await control.close();
      } catch (error) {
        controlFailure = error;
      }
      failures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
      if (controlFailure) failures.push(controlFailure);
    }
    if (failures.length)
      throw new AggregateError(
        primary === undefined ? failures : [primary, ...failures],
        "CLEANUP: retained unresolved ownership",
        { cause: primary },
      );
    if (primary) throw primary;
  });
});
