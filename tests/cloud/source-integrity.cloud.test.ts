import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import { expect as browserExpect } from "@playwright/test";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  DeploymentResourceSchema,
  newUuidV7,
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  BuildArtifactSchema,
  buildPayload,
  digest,
} from "../../apps/platform/src/deployments/build-artifact.js";
import {
  testDatabaseConfig,
  testDatabaseMigration,
  testDatabaseServer,
} from "../../apps/platform/tests/support/basic-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { SourceControlFixture } from "./providers/source-control.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
const hash = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");
function field(result: Record<string, unknown>, key: string): string {
  if (typeof result[key] !== "string") throw Error(`PRODUCT: missing ${key}`);
  return result[key];
}
// Independent TAR observer: no extraction, links, executing archived Git config,
// source logging or second product persistence path. Bound zstd before parsing.
function archiveFiles(bytes: Uint8Array): Record<string, string> {
  const tar = zstdDecompressSync(bytes, {
    maxOutputLength:
      DEFAULT_QUOTA_POLICY.workspace.maxExpandedSourceArchiveBytes,
  });
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `import tarfile,io,sys,json,hashlib
wanted={'src/client/App.tsx','source-added.txt','source-deleted.txt'}
result={}
with tarfile.open(fileobj=io.BytesIO(sys.stdin.buffer.read()),mode='r:') as t:
 for m in t.getmembers():
  p=m.name.removeprefix('./')
  if p not in wanted: continue
  if p in result or not m.isfile() or m.size>8388608: raise ValueError('invalid owned archive')
  result[p]=hashlib.sha256(t.extractfile(m).read()).hexdigest()
print(json.dumps(result))`,
      ],
      {
        input: tar,
        encoding: "utf8",
        maxBuffer: 4096,
        stdio: ["pipe", "pipe", "pipe"],
      },
    ),
  );
}

it.each([
  { database: false, completion: "reply_lost" as const },
  { database: true, completion: "request_lost" as const },
])(
  "preserves real source-to-release lineage database=$database completion=$completion",
  async ({ database, completion }) => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    const inspection = new OptionalDatabaseFixture(release);
    const control = new SourceControlFixture(
      release,
      config.cloudflare.platformServiceName,
    );
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let phase = "preflight",
      creationUnknown = false,
      primary: unknown;
    const failures: unknown[] = [];
    const report = (next: string) => {
      phase = next;
      console.info(
        "SOURCE_INTEGRITY_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    try {
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      // Fail before creation when the selected deployment lacks Task415 schema.
      await release.db.execute(
        (await import("drizzle-orm"))
          .sql`select source_continuity_bootstrap from projects limit 0`,
      );
      const ready = await fetch(`${config.platformUrl}/ready`, {
        signal: AbortSignal.timeout(10_000),
      });
      const serving = (await ready.json()) as { release?: string };
      const expected = execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim();
      expect(serving.release).toBe(expected);
      report("ordinary OAuth and Project admission");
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
          { name: `Source integrity ${runId}`, template: "basic" },
        ),
      );
      const project = {
        id: resource.id,
        internalId: parseId("project", resource.id),
      };
      projects.push(project);
      world.projectId = project.internalId;
      creationUnknown = false;
      await release.recordProjects([project.internalId]);
      await control.create(project.internalId, runId, world.cloudflare);
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      const read = async (path: string) =>
        field(await call("workspace.read", { path }), "content");
      const write = (path: string, content: string) =>
        call("workspace.write", { path, content });
      const exec = async (argv: string[]) => {
        const result = await call("workspace.exec", { argv });
        if (result.exit_code !== 0 || result.execution_outcome !== "completed")
          console.info(
            "SOURCE_INTEGRITY_COMMAND",
            JSON.stringify({
              runId,
              phase,
              exitCode: result.exit_code,
              outcome: result.execution_outcome,
              noTable:
                typeof result.stderr === "string" &&
                result.stderr.includes("no such table"),
            }),
          );
        expect(result).toMatchObject({
          execution_outcome: "completed",
          exit_code: 0,
        });
        return field(result, "stdout");
      };
      const production = async () =>
        ProductionResourceSchema.parse(await call("production.inspect"));
      const waitRelease = async (
        id: string,
        status: "succeeded" | "failed",
      ) => {
        await expect
          .poll(
            async () =>
              DeploymentResourceSchema.parse(
                await call("deployments.inspect", { deployment_id: id }),
              ).status,
            { timeout: 600_000, interval: 1000 },
          )
          .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
        expect(
          DeploymentResourceSchema.parse(
            await call("deployments.inspect", { deployment_id: id }),
          ).status,
        ).toBe(status);
      };
      const verifySource = async (expectedApp: string, added: boolean) => {
        const pair = await inspection.checkpoint(project.internalId);
        const bytes = await world.cloudflare.copySourceObject(
          project.internalId,
          `development-source/v1/${pair.source.providerBackupId}.tar.zst`,
        );
        expect(hash(bytes)).toBe(pair.source.sha256);
        expect(bytes.length).toBe(pair.source.sizeBytes);
        const observed = archiveFiles(bytes);
        expect(observed["src/client/App.tsx"]).toBe(hash(expectedApp));
        if (added) {
          expect(observed["source-added.txt"]).toBe(hash(`B added ${runId}`));
          expect(observed["source-deleted.txt"]).toBeUndefined();
        }
        console.info(
          "SOURCE_INTEGRITY_PAIR",
          JSON.stringify({
            runId,
            checkpointId: pair.checkpoint.id,
            sequence: pair.checkpoint.sequence,
            gitSha: pair.source.gitCommitSha,
            backupId: pair.source.id,
            archiveSha256: pair.source.sha256,
            appSha256: hash(expectedApp),
            snapshotId: pair.checkpoint.snapshotId,
          }),
        );
        return pair;
      };
      report("A initial ensure");
      await call("workspace.ensure", { start_development_process: true });
      if (database) {
        await call("projects.database.enable");
        await write("wrangler.jsonc", JSON.stringify(testDatabaseConfig));
        await write("migrations/0000_notes.sql", testDatabaseMigration);
        await write(
          "src/server/index.ts",
          testDatabaseServer.replace(
            'app.get("/api/database",',
            `app.get('/api/source-sentinel', async c => c.json(await c.env.DB.prepare('SELECT text FROM notes ORDER BY id LIMIT 2').all()));\napp.get("/api/database",`,
          ),
        );
      }
      report("A source writes");
      const aSource = `export function App(){ return <main><h1>A soundboard fixture ${runId}</h1></main>; }\n`;
      await write("src/client/App.tsx", aSource);
      await write("source-deleted.txt", `A deleted ${runId}`);
      if (database) {
        report("A database reconfiguration ensure");
        await call("workspace.ensure", { start_development_process: true });
        report("A D1 sentinel insert");
        await exec([
          "pnpm",
          "exec",
          "wrangler",
          "d1",
          "execute",
          "DB",
          "--local",
          "--persist-to=/workspace/.vibeeasy/d1",
          `--command=INSERT INTO notes(text) VALUES ('A sentinel ${runId}')`,
        ]);
      }
      report("A automatic checkpoint RPC");
      // A safety save establishes an immutable baseline without a build race.
      expect(
        await world.cloudflare.safetyCheckpoint(
          project.internalId,
          newUuidV7(),
        ),
      ).toMatchObject({ outcome: "checkpointed" });
      report("A archive verification");
      const a = await verifySource(aSource, false);
      report("A preview ensure");
      await call("workspace.ensure", { start_development_process: true });
      report("A private preview navigation");
      const page = await world.browser.newPage();
      await world.dashboardPreview.navigate(
        page,
        oauth.identity(),
        project.id,
        { waitUntil: "domcontentloaded", timeout: 30_000 },
      );
      await browserExpect(
        page.getByRole("heading", {
          name: `A soundboard fixture ${runId}`,
          exact: true,
        }),
      ).toBeVisible();
      report("actual native B mutation and completion fault");
      const beforeB = await world.cloudflare.sourceControl("inspect");
      const fault = (await world.cloudflare.sourceControl(
        "writeB",
        completion,
      )) as {
        outcome: string;
        actions: number;
        releases: number;
        appHash: string;
        owner: { token: string; epoch: number };
      };
      expect(fault).toMatchObject({
        outcome:
          completion === "reply_lost"
            ? "completed"
            : "workspace.outcome_unknown",
        actions: 1,
        releases: 1,
      });
      await browserExpect(
        page.getByRole("heading", {
          name: `B visual customizer ${runId}`,
          exact: true,
        }),
      ).toBeVisible({ timeout: 60_000 });
      if (completion === "request_lost") {
        report("fenced B remains served and A cannot be promoted");
        await expect(call("workspace.checkpoint")).rejects.toThrow(
          "workspace.recovery_required",
        );
        const observed = await world.cloudflare.sourceControl("inspect");
        expect(observed.destruction).toBeNull();
        expect(observed.compute.status).not.toBe("cold");
        expect(observed.generation).toBe(beforeB.generation);
        expect(observed.generation).toBeTruthy();
        expect(observed.recovery.status).toBe("blocked");
        expect(
          await world.cloudflare.sourceControl("stale", fault.owner),
        ).toEqual({ released: false, write: { kind: "ownership_revoked" } });
        // A new response from the extant Vite process confirms B after refusal.
        const module = await page.request.get(
          `${new URL(page.url()).origin}/src/client/App.tsx`,
        );
        expect(module.ok()).toBe(true);
        expect(await module.text()).toContain(`B visual customizer ${runId}`);
        const sentinel = await page.request.get(
          `${new URL(page.url()).origin}/api/source-sentinel`,
        );
        expect(JSON.stringify(await sentinel.json())).toContain(
          `B sentinel ${runId}`,
        );
        expect(
          (await inspection.checkpoint(project.internalId)).checkpoint.id,
        ).toBe(a.checkpoint.id);
        expect(
          await world.postgres.developmentCheckpointCount(project.internalId),
        ).toBe(1);
        expect(
          (await release.inventory(project.internalId)).releases,
        ).toHaveLength(0);
      } else {
        report("save B, prove archive and publish exact B");
        const bSource = await read("src/client/App.tsx");
        expect(hash(bSource)).toBe(fault.appHash);
        await call("workspace.checkpoint", { message: `B ${runId}` });
        const b = await verifySource(bSource, true),
          bDeployment = (await production()).desired;
        if (!bDeployment) throw Error("PRODUCT: B release intent missing");
        await waitRelease(bDeployment.id, "succeeded");
        const inventory = await release.inventory(project.internalId);
        const artifactRow = inventory.artifacts.find(
          (r) => r.deploymentId === parseId("deployment", bDeployment.id),
        );
        if (!artifactRow) throw Error("PRODUCT: B artifact missing");
        const artifact = BuildArtifactSchema.parse(artifactRow.descriptor);
        expect(artifact).toMatchObject({
          checkpointId: b.checkpoint.id,
          sourceBackupId: b.source.id,
          gitCommitSha: b.source.gitCommitSha,
          backupSha256: b.source.sha256,
          fingerprint: artifactRow.fingerprint,
        });
        const artifactBytes = await world.cloudflare.copyBuildArtifact(
          artifact.objectKey,
        );
        expect(digest(artifactBytes)).toBe(artifact.payloadSha256);
        const payload = buildPayload(
          JSON.parse(new TextDecoder().decode(artifactBytes)),
          DEFAULT_QUOTA_POLICY.deployments,
        );
        expect(
          payload.assets.some((entry) =>
            Buffer.from(entry.bytes, "base64")
              .toString()
              .includes(`B visual customizer ${runId}`),
          ),
        ).toBe(true);
        const url = (await production()).production_url;
        if (!url) throw Error("PRODUCT: B Live URL missing");
        const live = await world.browser.newPage();
        await expect
          .poll(
            async () => {
              await live.goto(url, {
                waitUntil: "domcontentloaded",
                timeout: 30_000,
              });
              return live
                .getByRole("heading", {
                  name: `B visual customizer ${runId}`,
                  exact: true,
                })
                .count();
            },
            { timeout: 120_000, interval: 1000 },
          )
          .toBe(1);
        report("clean physical loss, exact B recovery and saved failing C");
        await page.close();
        // Observe the real retirement condition; an attributed operator reset
        // deliberately retains risk and cannot certify clean cold recovery.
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
        const retired = await world.cloudflare.sourceControl("inspect");
        expect(retired.destruction).toMatchObject({
          purpose: "idle_retirement",
          continuity: "verified_retirement",
          continuityRisk: false,
        });
        const retiredB = await verifySource(bSource, true);
        expect(retiredB.source.gitCommitSha).toBe(b.source.gitCommitSha);
        report("cold B source read");
        expect(await read("src/client/App.tsx")).toBe(bSource);
        report("C source write");
        const cSource = bSource.replace(
          `B visual customizer ${runId}`,
          `C visual customizer ${runId}`,
        );
        await write("src/client/App.tsx", cSource);
        report("C build-only Vite plugin setup");
        const vite = await read("vite.config.ts");
        await write(
          "vite.config.ts",
          "const acceptanceBarrier = { name: 'source-integrity-C', apply: 'build', buildStart() { throw Error('owned_C_compile_failure'); } };\n" +
            vite.replace("plugins: [", "plugins: [acceptanceBarrier,"),
        );
        report("C manual checkpoint");
        await call("workspace.checkpoint", { message: `C ${runId}` });
        const c = await verifySource(cSource, true),
          cDeployment = (await production()).desired;
        if (!cDeployment) throw Error("PRODUCT: C release intent missing");
        await waitRelease(cDeployment.id, "failed");
        expect((await production()).current?.id).toBe(bDeployment.id);
        expect(await read("src/client/App.tsx")).toBe(cSource);
        expect(
          (await inspection.checkpoint(project.internalId)).checkpoint.id,
        ).toBe(c.checkpoint.id);
        expect(
          await world.cloudflare.sourceControl("stale", fault.owner),
        ).toEqual({ released: false, write: { kind: "ownership_revoked" } });
        await live.reload({ waitUntil: "domcontentloaded" });
        await browserExpect(
          live.getByRole("heading", {
            name: `B visual customizer ${runId}`,
            exact: true,
          }),
        ).toBeVisible();
        expect((await release.route(project.internalId))?.deployment).toBe(
          bDeployment.id,
        );
        console.info(
          "SOURCE_INTEGRITY_RELEASE",
          JSON.stringify({
            runId,
            bDeploymentId: bDeployment.id,
            cDeploymentId: cDeployment.id,
            artifactFingerprint: artifact.fingerprint,
            savedC: c.checkpoint.id,
            liveB: true,
          }),
        );
      }
    } catch (error) {
      primary = error;
      console.error(
        "SOURCE_INTEGRITY_FAILURE",
        JSON.stringify({
          runId,
          phase,
          ...failureEvidence(error),
          fixtureFailure:
            error instanceof Error &&
            /^(?:PROVIDER_ASSERTION|FIXTURE|PREFLIGHT|PRODUCT):[A-Za-z0-9 _:./-]{1,160}$/.test(
              error.message,
            )
              ? error.message
              : undefined,
        }),
      );
    } finally {
      failures.push(
        ...(await cleanupAcceptance(world, release, projects, creationUnknown)),
      );
      try {
        await control.close();
      } catch {
        failures.push(Error("CLEANUP: private source control unresolved"));
      }
      try {
        await release.closeControl();
        if (!failures.length) await release.discardReceipt();
      } catch {
        failures.push(Error("CLEANUP: release control/receipt unresolved"));
      }
    }
    if (failures.length)
      throw new AggregateError(
        failures,
        "CLEANUP: source-integrity ownership unresolved",
      );
    if (primary)
      throw Error(
        `SOURCE_INTEGRITY: failed at ${phase}; external details withheld`,
      );
  },
);
