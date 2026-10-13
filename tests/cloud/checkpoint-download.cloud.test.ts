import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect as browserExpect } from "@playwright/test";
import { DEFAULT_QUOTA_POLICY, getEnvironmentConfig } from "@vibeeasy/config";
import { newUuidV7, parseProjectId } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { publicationBytes } from "../../apps/platform/src/deployments/publication.js";
import { withSourceDownloadFirefox } from "./checkpoint-download-browser.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
const dashboard = getEnvironmentConfig("development").dashboardUrl;
if (config.platformUrl !== getEnvironmentConfig("development").platformUrl)
  throw new Error(
    "PREFLIGHT: source download acceptance targets development only",
  );

// Git objects, not the converter or mutable checkout, define the expected ZIP.
const gitManifest = `
const cp=require('node:child_process'),crypto=require('node:crypto');
const entries=cp.execFileSync('git',['ls-tree','-rz','--full-tree','HEAD']).toString().split('\\0').filter(Boolean);
const manifest={};
for(const entry of entries){
 const [metadata,path]=entry.split('\\t'); const [mode,type,object]=metadata.split(' ');
 if(type!=='blob')throw Error('unsupported fixture Git entry');
 const bytes=cp.execFileSync('git',['cat-file','blob',object]);
 manifest[path]={sha256:crypto.createHash('sha256').update(bytes).digest('hex'),mode:mode==='120000'?0o120777:parseInt(mode,8)};
}
console.log(JSON.stringify(manifest));`;
const zipManifest = `
import hashlib,json,stat,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 assert len(z.namelist())==len(set(z.namelist()))
 assert not any('.git' in p.split('/') for p in z.namelist())
 result={}
 for i in z.infolist():
  assert not i.filename.startswith('/') and '..' not in i.filename.split('/')
  assert not i.filename.startswith(('.vibeeasy/','.wrangler/','node_modules/'))
  if i.is_dir(): continue
  assert i.create_system==3
  mode=i.external_attr>>16
  assert stat.S_ISREG(mode) or stat.S_ISLNK(mode)
  result[i.filename]={'sha256':hashlib.sha256(z.read(i)).hexdigest(),'mode':mode}
 print(json.dumps(result))`;

describe("hosted dashboard checkpoint source download", () => {
  it("captures two consecutive automatic source checkpoints without download activity", async () => {
    const release = new ProductionReleaseFixture(config);
    const inspection = new OptionalDatabaseFixture(release);
    const world = new CloudAcceptanceWorld(config);
    const projects: { id: string; internalId: string }[] = [];
    let creationUnknown = false;
    let primary: unknown;
    let failures: unknown[] = [];
    let intent: string | undefined;
    try {
      await release.preflight();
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
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      creationUnknown = true;
      const project = await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        { template: "basic", name: `Repeated source ${world.runId}` },
      );
      const id = parseProjectId(project.id);
      world.projectId = id;
      projects.push({ id: project.id, internalId: id });
      creationUnknown = false;
      const client = world.client;
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      await call("workspace.ensure", { start_development_process: true });
      const shas: string[] = [];
      for (const marker of ["A", "C"]) {
        await call("workspace.write", {
          path: "checkpoint-proof.txt",
          content: `${marker}\n`,
        });
        intent = newUuidV7();
        console.info("SOURCE_CHECKPOINT_INTENT", {
          runId: world.runId,
          projectId: project.id,
          intent,
          marker,
        });
        expect(
          await world.cloudflare.safetyCheckpoint(id, intent),
        ).toMatchObject({ outcome: "checkpointed" });
        const pair = await inspection.checkpoint(id);
        expect(pair.checkpoint).toMatchObject({
          reason: "automatic",
          status: "ready",
          snapshotId: null,
        });
        shas.push(pair.source.gitCommitSha);
      }
      expect(shas[0]).not.toBe(shas[1]);
      expect((await release.inventory(id)).releases).toEqual([]);
      console.info("SOURCE_CHECKPOINT_REPEAT", {
        runId: world.runId,
        projectId: project.id,
        shas,
        passed: true,
      });
    } catch (error) {
      primary = error;
      const pair = world.projectId
        ? await inspection.checkpoint(world.projectId).catch(() => null)
        : null;
      console.error("SOURCE_CHECKPOINT_REPEAT_FAILURE", {
        runId: world.runId,
        projectId: projects[0]?.id,
        intent,
        readyCheckpoint: pair?.checkpoint.id,
        readySha: pair?.source.gitCommitSha,
        ...failureEvidence(error),
      });
    } finally {
      failures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
      try {
        await world.cloudflare.cleanup(undefined);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "CLEANUP: repeated checkpoint ownership unresolved",
      );
    if (primary) throw primary;
  });
  it("saves exact committed source, excludes dirty edits, pins selection and fails closed without waking cold compute", async () => {
    const release = new ProductionReleaseFixture(config);
    const inspection = new OptionalDatabaseFixture(release);
    const world = new CloudAcceptanceWorld(config);
    const projects: { id: string; internalId: string }[] = [];
    const directory = await mkdtemp(join(tmpdir(), "vibeeasy-392-"));
    let creationUnknown = false;
    let primary: unknown;
    let phase = "preflight";
    let failures: unknown[] = [];
    const report = (next: string) => {
      phase = next;
      console.info("SOURCE_DOWNLOAD_PHASE", { runId: world.runId, phase });
    };
    try {
      await release.preflight();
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
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      const identity = oauth.identity();
      creationUnknown = true;
      const resource = await createDashboardProject(
        config.platformUrl,
        identity.sessionCookie,
        {
          name: `Source ${world.runId}`,
          template: "basic",
        },
      );
      const id = parseProjectId(resource.id);
      world.projectId = id;
      projects.push({ id: resource.id, internalId: id });
      creationUnknown = false;
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: resource.id, ...args });
      const exec = async (argv: string[]) => {
        const result = await call("workspace.exec", { argv });
        expect(result).toMatchObject({
          execution_outcome: "completed",
          exit_code: 0,
          truncated: false,
        });
        if (typeof result.stdout !== "string")
          throw new Error("PRODUCT: missing bounded stdout");
        return result.stdout.trim();
      };
      const state = async () => {
        const project = await release.db.query.projects.findFirst({
          where: eq(schema.projects.id, id),
        });
        const inventory = await release.inventory(id);
        return {
          pointer: project?.currentDevelopmentCheckpointId,
          activity: project?.lastActivityAt,
          sequence: project?.developmentCheckpointSequence,
          checkpoints: await world.postgres.developmentCheckpointCount(id),
          sources: await release.db.query.developmentSourceBackups.findMany({
            where: eq(schema.developmentSourceBackups.projectId, id),
          }),
          releases: inventory.releases,
          artifacts: inventory.artifacts,
          candidates: inventory.candidates,
          databases: inventory.databases,
        };
      };
      const page = await world.browser.newPage();
      page.setDefaultTimeout(30_000);
      // Always use the shipped JS decoder; browser native zstd is not a prerequisite.
      await page.context().addInitScript(() => {
        Object.defineProperty(globalThis, "DecompressionStream", {
          value: undefined,
        });
      });
      report("ordinary dashboard login and no checkpoint");
      await page.goto(dashboard);
      await page.getByLabel("Email").fill(identity.email);
      await page.getByLabel("Password").fill(identity.password);
      await page.getByLabel("Password").press("Enter");
      await browserExpect(
        page.getByRole("link", { name: resource.name, exact: true }),
      ).toBeVisible();
      await page
        .getByRole("link", { name: resource.name, exact: true })
        .click();
      await page.getByRole("link", { name: "Code", exact: true }).click();
      const button = page.getByRole("button", {
        name: "Download source code",
        exact: true,
      });
      await browserExpect(button).toBeDisabled();
      await browserExpect(
        page.getByText("Save a checkpoint before downloading."),
      ).toBeVisible();
      const path = `/api/projects/${resource.id}/source-archive`;
      const platformPath = `/v1/control-panel/projects/${resource.id}/source-archive`;
      const empty = await page.request.get(`${dashboard}${path}`, {
        headers: { Origin: dashboard },
      });
      expect(empty.status()).toBe(409);
      await empty.dispose();
      expect(await call("workspace.status")).toMatchObject({
        workspace: { status: "cold" },
      });

      report(
        "real source capture A with binary, hidden, executable and safe link",
      );
      await call("workspace.ensure", { start_development_process: true });
      await exec([
        "node",
        "-e",
        `const fs=require('node:fs');fs.mkdirSync('download-fixture');fs.writeFileSync('download-fixture/source.txt','saved A\\n');fs.writeFileSync('download-fixture/asset.bin',Buffer.from([0,255,1,128]));fs.writeFileSync('download-fixture/.hidden','hidden source\\n');fs.writeFileSync('download-fixture/run.sh','#!/bin/sh\\necho source\\n',{mode:0o755});fs.symlinkSync('source.txt','download-fixture/link');`,
      ]);
      const checkpoint = async () => {
        expect(
          await world.cloudflare.safetyCheckpoint(id, newUuidV7()),
        ).toMatchObject({ outcome: "checkpointed" });
        const pair = await inspection.checkpoint(id);
        expect(pair.checkpoint).toMatchObject({
          status: "ready",
          reason: "automatic",
          snapshotId: null,
        });
        expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
          pair.source.gitCommitSha,
        );
        expect(
          await world.cloudflare.inspectSourceObject(
            id,
            `development-source/v1/${pair.source.providerBackupId}.tar.zst`,
          ),
        ).toEqual({ sizeBytes: pair.source.sizeBytes });
        return {
          ...pair,
          manifest: JSON.parse(await exec(["node", "-e", gitManifest])),
        };
      };
      const a = await checkpoint();
      const refresh = async () => {
        await page
          .getByRole("button", { name: "Refresh Project", exact: true })
          .click();
        await browserExpect(button).toBeEnabled();
      };
      await refresh();
      let downloads = 0;
      page.on("download", () => {
        downloads++;
      });
      const save = async (selected: typeof a, label: string) => {
        const before = await state();
        // CDP cannot reliably retain streamed fetch bodies after a Blob download
        // navigation. Independently inspect real BFF bytes before clicking;
        // the shipped browser decoder still verifies its own received bytes.
        const raw = await page.request.get(`${dashboard}${path}`, {
          headers: { Origin: dashboard },
        });
        try {
          expect(raw.status()).toBe(200);
          const bytes = await raw.body();
          expect(bytes.length).toBe(selected.source.sizeBytes);
          expect(bytes.length).toBeLessThanOrEqual(
            DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes,
          );
          expect(createHash("sha256").update(bytes).digest("hex")).toBe(
            selected.source.sha256,
          );
        } finally {
          await raw.dispose();
        }
        const responseEvent = page.waitForResponse(
          (res) => new URL(res.url()).pathname === path,
        );
        const downloadEvent = page.waitForEvent("download");
        void downloadEvent.catch(() => {});
        await button.click();
        const response = await responseEvent;
        expect(response.status()).toBe(200);
        const headers = response.headers();
        expect(headers["x-vibeeasy-source-size"]).toBe(
          String(selected.source.sizeBytes),
        );
        expect(headers["x-vibeeasy-source-sha256"]).toBe(
          selected.source.sha256,
        );
        expect(headers["x-vibeeasy-source-commit"]).toBe(
          selected.source.gitCommitSha,
        );
        expect(headers["cache-control"]).toContain("no-store");
        expect(headers["content-type"]).toBe("application/octet-stream");
        expect(headers["content-encoding"]).toBeUndefined();
        await browserExpect(
          page.getByText(
            "Source ZIP prepared. Your browser will save the download.",
            { exact: true },
          ),
        ).toBeVisible();
        const download = await downloadEvent;
        expect(await download.failure()).toBeNull();
        expect(download.suggestedFilename()).toBe(
          `${resource.name.replace(/[^a-zA-Z0-9_-]+/g, "-")}-${selected.source.gitCommitSha.slice(0, 12)}.zip`,
        );
        const zip = join(directory, `${label}.zip`);
        await download.saveAs(zip);
        const actual = JSON.parse(
          execFileSync("python3", ["-c", zipManifest, zip], {
            encoding: "utf8",
            maxBuffer: 1024 * 1024,
          }),
        );
        expect(actual).toEqual(selected.manifest);
        expect(await state()).toEqual(before);
      };
      await save(a, "a");
      report("cancel discards a late genuine hosted response");
      const beforeCancel = await state();
      const downloadsBeforeCancel = downloads;
      let releaseResponse: () => void = () => {};
      let acquiredResponse: () => void = () => {};
      const acquired = new Promise<void>((resolve) => {
        acquiredResponse = resolve;
      });
      const delayed = new Promise<void>((resolve) => {
        releaseResponse = resolve;
      });
      let completedRoute: () => void = () => {};
      const completed = new Promise<void>((resolve) => {
        completedRoute = resolve;
      });
      const archiveUrl = `${dashboard}${path}`;
      await page.route(
        archiveUrl,
        async (route) => {
          const response = await route.fetch();
          acquiredResponse();
          try {
            await delayed;
            // Browser cancellation can already have closed the intercepted request.
            await route.fulfill({ response }).catch(() => {});
          } finally {
            await response.dispose();
            completedRoute();
          }
        },
        { times: 1 },
      );
      try {
        await button.click();
        await acquired;
        await page
          .getByRole("button", { name: "Cancel download", exact: true })
          .click();
        releaseResponse();
        await completed;
        await browserExpect(
          page.getByText("Source download cancelled.", { exact: true }),
        ).toBeVisible();
        await browserExpect(button).toBeEnabled();
        expect(downloads).toBe(downloadsBeforeCancel);
        expect(await state()).toEqual(beforeCancel);
      } finally {
        releaseResponse();
        await page.unroute(archiveUrl);
      }
      report("dirty B excluded");
      await call("workspace.write", {
        path: "download-fixture/source.txt",
        content: "dirty B\n",
      });
      await save(a, "dirty-b");
      report("finalized C reflected by next download");
      const pinned = await fetch(`${config.platformUrl}${platformPath}`, {
        headers: { Cookie: identity.sessionCookie },
        signal: AbortSignal.timeout(150_000),
        redirect: "manual",
      });
      expect(pinned.status).toBe(200);
      expect(pinned.headers.get("x-vibeeasy-source-commit")).toBe(
        a.source.gitCommitSha,
      );
      await call("workspace.write", {
        path: "download-fixture/source.txt",
        content: "saved C\n",
      });
      const c = await checkpoint();
      const pinnedBytes = await publicationBytes(
        pinned.body,
        DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes,
        AbortSignal.timeout(15_000),
      );
      expect(createHash("sha256").update(pinnedBytes).digest("hex")).toBe(
        a.source.sha256,
      );
      expect(c.source.gitCommitSha).not.toBe(a.source.gitCommitSha);
      await refresh();
      await save(c, "c");
      report("Linux Firefox hosted BFF, codec and native ZIP save");
      await withSourceDownloadFirefox(world.runId, async (browser) => {
        const context = await browser.newContext({
          viewport: { width: 375, height: 900 },
        });
        try {
          const firefoxPage = await context.newPage();
          await context.addInitScript(() => {
            Object.defineProperty(globalThis, "DecompressionStream", {
              value: undefined,
            });
          });
          await firefoxPage.goto(dashboard);
          await firefoxPage.getByLabel("Email").fill(identity.email);
          await firefoxPage.getByLabel("Password").fill(identity.password);
          await firefoxPage.getByLabel("Password").press("Enter");
          await firefoxPage
            .getByRole("link", { name: resource.name, exact: true })
            .click();
          await firefoxPage
            .getByRole("link", { name: "Code", exact: true })
            .click();
          const before = await state();
          const downloadEvent = firefoxPage.waitForEvent("download");
          void downloadEvent.catch(() => {});
          await firefoxPage
            .getByRole("button", { name: "Download source code", exact: true })
            .click();
          await browserExpect(
            firefoxPage.getByText(
              "Source ZIP prepared. Your browser will save the download.",
              { exact: true },
            ),
          ).toBeVisible();
          const download = await downloadEvent;
          expect(await download.failure()).toBeNull();
          const zip = join(directory, "firefox.zip");
          await download.saveAs(zip);
          expect(
            JSON.parse(
              execFileSync("python3", ["-c", zipManifest, zip], {
                encoding: "utf8",
                maxBuffer: 1024 * 1024,
              }),
            ),
          ).toEqual(c.manifest);
          expect(await state()).toEqual(before);
          const logout = await firefoxPage.request.post(
            `${dashboard}/api/sign-out`,
            { headers: { Origin: dashboard }, data: {} },
          );
          expect(logout.status()).toBe(204);
          await logout.dispose();
        } finally {
          await context.close();
        }
      });

      report("staged newer checkpoint cannot replace ready C");
      const stagedId = newUuidV7();
      await release.db.insert(schema.developmentCheckpoints).values({
        id: stagedId,
        projectId: id,
        sourceBackupId: a.source.id,
        sequence: c.checkpoint.sequence + 1,
      });
      try {
        await save(c, "staged");
      } finally {
        await release.db
          .delete(schema.developmentCheckpoints)
          .where(eq(schema.developmentCheckpoints.id, stagedId));
      }

      report("physically cold source download without runtime wake");
      await world.cloudflare.destroyPhysicalState(id);
      expect(await call("workspace.status")).toMatchObject({
        workspace: { status: "cold" },
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await browserExpect(button).toBeEnabled();
      await save(c, "cold");
      expect(await call("workspace.status")).toMatchObject({
        workspace: { status: "cold" },
      });
      const noRelease = await state();
      expect(noRelease.releases).toEqual([]);
      expect(noRelease.candidates).toEqual([]);
      expect(noRelease.artifacts).toEqual([]);
      expect(noRelease.databases).toEqual([]);

      report("anonymous, bearer, mixed and cross-origin denial");
      for (const headers of [
        {},
        { Authorization: `Bearer ${identity.accessToken}` },
        {
          Cookie: identity.sessionCookie,
          Authorization: `Bearer ${identity.accessToken}`,
        },
      ]) {
        const denied = await fetch(`${config.platformUrl}${platformPath}`, {
          headers,
          redirect: "manual",
          signal: AbortSignal.timeout(15_000),
        });
        expect(denied.status).toBe(401);
        expect(denied.headers.get("cache-control")).toContain("no-store");
        expect(denied.headers.has("x-vibeeasy-source-sha256")).toBe(false);
        await denied.body?.cancel();
      }
      const cross = await page.request.get(`${dashboard}${path}`, {
        headers: {
          Origin: "https://attacker.invalid",
          "Sec-Fetch-Site": "cross-site",
        },
      });
      expect(cross.status()).toBe(403);
      await cross.dispose();
      await CloudAcceptanceWorld.run(config, async (foreign) => {
        const other = await CloudOAuthFlow.create(
          config.authUrl,
          foreign.runId,
          foreign.postgres,
          (email) => {
            foreign.userEmail = email;
          },
        );
        foreign.workspaceId = (
          await foreign.postgres.personalWorkspace(other.email)
        ).internalId;
        foreign.client = await CloudMcpClient.authorize(
          config.platformUrl,
          other,
        );
        const denied = await fetch(`${config.platformUrl}${platformPath}`, {
          headers: { Cookie: other.identity().sessionCookie },
          redirect: "manual",
          signal: AbortSignal.timeout(15_000),
        });
        expect([403, 404]).toContain(denied.status);
        expect(denied.headers.has("x-vibeeasy-source-sha256")).toBe(false);
        await denied.body?.cancel();
      });

      report("archived owner and corrupt integrity fail closed");
      await call("projects.archive");
      await page.reload({ waitUntil: "domcontentloaded" });
      await browserExpect(button).toBeEnabled();
      await save(c, "archived");
      report("real checkpoint with nonportable source fails safely");
      await call("projects.reopen");
      await exec([
        "node",
        "-e",
        "require('node:fs').writeFileSync('download-fixture/unsafe:name','malformed export fixture\\n')",
      ]);
      const malformed = await checkpoint();
      await world.cloudflare.destroyPhysicalState(id);
      await page.reload({ waitUntil: "domcontentloaded" });
      await browserExpect(button).toBeEnabled();
      const expectFailure = async (message: string) => {
        const before = downloads;
        const response = page.waitForResponse(
          (res) => new URL(res.url()).pathname === path,
        );
        await button.click();
        await response;
        await browserExpect(
          page.getByText(message, { exact: true }),
        ).toBeVisible();
        await browserExpect(button).toBeEnabled();
        expect(downloads).toBe(before);
      };
      await expectFailure(
        "This checkpoint contains paths or links that cannot be safely exported.",
      );
      await release.db
        .update(schema.developmentSourceBackups)
        .set({ sha256: "0".repeat(64) })
        .where(eq(schema.developmentSourceBackups.id, malformed.source.id));
      try {
        await expectFailure(
          "The saved source archive failed verification. Try downloading again.",
        );
      } finally {
        await release.db
          .update(schema.developmentSourceBackups)
          .set({ sha256: malformed.source.sha256 })
          .where(eq(schema.developmentSourceBackups.id, malformed.source.id));
      }
      report("compressed allocation bound rejects before conversion");
      await release.db
        .update(schema.developmentSourceBackups)
        .set({
          sizeBytes: DEFAULT_QUOTA_POLICY.workspace.maxSourceArchiveBytes + 1,
        })
        .where(eq(schema.developmentSourceBackups.id, malformed.source.id));
      try {
        await expectFailure(
          "This checkpoint exceeds the source download size or file limit.",
        );
      } finally {
        await release.db
          .update(schema.developmentSourceBackups)
          .set({
            sizeBytes: malformed.source.sizeBytes,
          })
          .where(eq(schema.developmentSourceBackups.id, malformed.source.id));
      }
      report("missing current object has no older backup fallback");
      await world.cloudflare.deleteSourceObjects(id, [
        `development-source/v1/${malformed.source.providerBackupId}.tar.zst`,
      ]);
      await expectFailure("Saved source could not be downloaded. Try again.");
      expect((await inspection.checkpoint(id)).checkpoint.id).toBe(
        malformed.checkpoint.id,
      );
      expect(await call("workspace.status")).toMatchObject({
        workspace: { status: "cold" },
      });
      report("revoked dashboard human cannot read");
      const cookies = (await page.context().cookies(dashboard))
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join("; ");
      const signout = await page.request.post(`${dashboard}/api/sign-out`, {
        headers: { Origin: dashboard },
        data: {},
      });
      expect(signout.status()).toBe(204);
      await signout.dispose();
      const revoked = await fetch(`${config.platformUrl}${platformPath}`, {
        headers: { Cookie: cookies },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      expect(revoked.status).toBe(401);
      await revoked.body?.cancel();
      console.info("SOURCE_DOWNLOAD_ACCEPTANCE", {
        runId: world.runId,
        projectId: resource.id,
        checkpointA: a.source.gitCommitSha,
        checkpointC: c.source.gitCommitSha,
        archiveBytes: c.source.sizeBytes,
        files: Object.keys(c.manifest).length,
        downloads,
        browsers: ["Chromium", "Linux Firefox"],
        passed: true,
      });
    } catch (error) {
      primary = error;
      console.error("SOURCE_DOWNLOAD_FAILURE", {
        runId: world.runId,
        phase,
        ...failureEvidence(error),
      });
    } finally {
      failures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
      // PostgreSQL teardown may reopen the private operator to delete source
      // objects after compute teardown. Settle that exact owned child as well.
      try {
        await world.cloudflare.cleanup(undefined);
      } catch (error) {
        failures.push(error);
      }
      await rm(directory, { recursive: true, force: true });
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "CLEANUP: source download ownership unresolved",
      );
    if (primary) throw primary;
  });
});
