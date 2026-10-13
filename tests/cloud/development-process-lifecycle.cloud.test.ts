import { describe, expect, it } from "vitest";
import { DEFAULT_RUNTIME_CONFIG } from "../../packages/config/src/index.js";
import {
  CodeOutlineResultSchema,
  parseId,
} from "../../packages/contracts/src/index.js";
import { prepareBasicTestApplication } from "./basic-test-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { captureRoleIdentityDiagnostic } from "./role-diagnostics.js";

const config = cloudTestConfig();

function field(result: Record<string, unknown>, key: string): string {
  const value = result[key];
  if (typeof value !== "string") throw new Error(`PRODUCT: expected ${key}`);
  return value;
}

// Private image seam: exercise the shipped helper with controlled observations.
// This proves exit/PID-reuse decisions, not the frequency of real kernel races.
const identityRaceScript = `
import assert from 'node:assert/strict';
import { supervisorAlive } from '/opt/vibeeasy-runtime/process-identity.mjs';
const script = '/opt/vibeeasy-runtime/process-supervisor.mjs';
const record = { supervisorPid: 41, supervisorBirth: '100', token: 'owned', generation: 'generation', role: 'dev' };
const live = { birth: '100', state: 'S' };
const args = 'node\\0' + script + '\\0role-run\\0' + JSON.stringify(record) + '\\0';
let cases = 0;
for (const exited of [null, { birth: '100', state: 'Z' }]) {
  for (const commandLine of ['', args]) {
    let reads = 0;
    assert.equal(supervisorAlive(record, () => ++reads === 1 ? live : exited, () => commandLine, script), false);
    cases++;
  }
}
for (const replacement of [live, { birth: '101', state: 'S' }, { birth: '101', state: 'Z' }]) {
  let reads = 0;
  assert.throws(() => supervisorAlive(record, () => ++reads === 1 ? live : replacement, () => '', script), /role_identity_unknown/);
  cases++;
}
assert.equal(cases, 7);
console.log(JSON.stringify({ cases, exitedConverges: true, reuseFailsClosed: true }));`;

// Source/runtime records belong exclusively to this receipt-owned Project.
// Validate live child and supervisor births before terminating the semantic role.
const roleScript = (role: "dev" | "semantic", terminate = false) => `
const fs = require('node:fs');
const root = '/workspace/.vibeeasy-runtime';
const generation = fs.readFileSync(root + '/generation', 'utf8');
const record = JSON.parse(fs.readFileSync(root + '/' + generation + '/${role}/record.json', 'utf8'));
if (record.role !== '${role}' || record.generation !== generation || record.cwd !== '/workspace/project') throw Error('owned role mismatch');
for (const [pid, birth] of [[record.pid, record.birth], [record.supervisorPid, record.supervisorBirth]]) {
  if (!Number.isSafeInteger(pid) || pid <= 1) throw Error('owned process mismatch');
  const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8').slice(fs.readFileSync('/proc/' + pid + '/stat', 'utf8').lastIndexOf(')') + 1).trim().split(/\\s+/);
  if (stat[19] !== birth || stat[0] === 'Z') throw Error('owned process birth mismatch');
}
const args = fs.readFileSync('/proc/' + record.supervisorPid + '/cmdline', 'utf8').split('\\0');
const [script, mode, encoded] = args.slice(-4, -1);
const launch = JSON.parse(encoded);
if (script !== '/opt/vibeeasy-runtime/process-supervisor.mjs' || mode !== 'role-run' || launch.token !== record.token || launch.generation !== generation || launch.role !== '${role}') throw Error('owned supervisor mismatch');
${terminate ? "process.kill(record.pid, 'SIGTERM');" : ""}
console.log(JSON.stringify({ token: record.token, generation }));`;

describe("real-development process lifecycle", () => {
  it("passes two consecutive fresh owned startup, replacement, semantic restart and checkpoint journeys", async () => {
    expect(config.environment).toBe("test");
    expect(DEFAULT_RUNTIME_CONFIG.workspace.semanticReadyTimeoutMs).toBe(
      60_000,
    );
    // One sequential test stops immediately after any failure, including cleanup.
    for (let run = 1; run <= 2; run++) {
      const runId = createRunId();
      const world = new CloudAcceptanceWorld(config, runId);
      let phase = "preflight";
      let checkpointAttempted = false;
      let projectCreateAttempted = false;
      let primary: unknown;
      const cleanupErrors: unknown[] = [];
      const timings: Record<string, number> = {};
      const timed = async <T>(name: string, action: () => Promise<T>) => {
        phase = name;
        const start = Date.now();
        try {
          return await action();
        } finally {
          timings[name] = Date.now() - start;
          console.info(
            "CLOUD_PROCESS_PHASE",
            JSON.stringify({
              runId,
              run,
              phase: name,
              elapsedMs: timings[name],
            }),
          );
        }
      };
      try {
        await world.cloudflare.verifyNativeTarget();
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
        world.client = await CloudMcpClient.authorize(
          config.platformUrl,
          oauth,
        );
        const client = world.client;
        await client.listTools();
        projectCreateAttempted = true;
        const projectId = field(
          await createDashboardProject(
            config.platformUrl,
            oauth.identity().sessionCookie,
            {
              // Supported Basic; the explicit observation/recovery application is authored below.
              template: "basic",
              name: `Process lifecycle ${runId}`,
            },
          ),
          "id",
        );
        const internalProjectId = parseId("project", projectId);
        world.projectId = internalProjectId;
        console.info(
          "CLOUD_PROCESS_OWNERSHIP",
          JSON.stringify({
            runId,
            run,
            projectId,
            internalProjectId: world.projectId,
          }),
        );
        const exec = async (argv: string[]) => {
          const result = await client.callTool("workspace.exec", {
            project_id: projectId,
            argv,
          });
          if (result.exit_code !== 0) {
            const stderr =
              typeof result.stderr === "string" ? result.stderr : "";
            console.info(
              "CLOUD_PROCESS_COMMAND_FAILURE",
              JSON.stringify({
                exitCode: result.exit_code,
                category:
                  [
                    "ENOENT",
                    "owned role mismatch",
                    "owned process birth mismatch",
                    "owned supervisor mismatch",
                  ].find((value) => stderr.includes(value)) ?? "other",
              }),
            );
          }
          expect(result).toMatchObject({
            exit_code: 0,
            timed_out: false,
            execution_outcome: "completed",
            truncated: false,
          });
          return field(result, "stdout").trim();
        };
        const read = async (path: string) =>
          field(
            await client.callTool("workspace.read", {
              project_id: projectId,
              path,
            }),
            "content",
          );
        const ensure = async (marker = "Temperature studio") => {
          const result = await client.callTool("workspace.ensure", {
            start_development_process: true,
            project_id: projectId,
          });
          expect(result).toMatchObject({ workspace: { status: "ready" } });
          await exec(["node", "-e", roleScript("dev")]);
          expect(Object.hasOwn(result ?? {}, "preview_url")).toBe(false);
          expect(result.preview).toMatchObject({ status: "unknown" });
          await world.browser.open(
            await world.dashboardPreview.url(oauth.identity(), projectId),
            marker,
          );
          await world.browser.close();
        };
        expect(
          await client.callTool("workspace.status", { project_id: projectId }),
        ).toMatchObject({ workspace: { status: "cold" } });
        await timed("cold startup and preview", ensure);
        const bootBefore = await exec([
          "cat",
          "/proc/sys/kernel/random/boot_id",
        ]);
        await timed("physical replacement and startup", async () => {
          await world.cloudflare.destroyPhysicalState(internalProjectId);
          await ensure();
        });
        const bootAfter = await exec([
          "cat",
          "/proc/sys/kernel/random/boot_id",
        ]);
        expect(bootAfter).not.toBe(bootBefore);
        await timed("author database observation application", async () => {
          await prepareBasicTestApplication(client, projectId);
          await ensure("VIBEEASY_E2E_INITIAL");
        });
        const source = await read("src/App.tsx");
        const outline = async () => {
          const result = CodeOutlineResultSchema.parse(
            await client.callTool("code.outline", {
              project_id: projectId,
              path: "src/App.tsx",
            }),
          );
          expect(result.symbols.length).toBeGreaterThan(0);
        };
        await timed("semantic cold readiness", outline);
        const firstSemantic = JSON.parse(
          await exec(["node", "-e", roleScript("semantic", true)]),
        );
        await timed("semantic restart", outline);
        const nextSemantic = JSON.parse(
          await exec(["node", "-e", roleScript("semantic")]),
        );
        expect(nextSemantic.token).not.toBe(firstSemantic.token);
        expect(nextSemantic.generation).toBe(firstSemantic.generation);
        expect(await read("src/App.tsx")).toBe(source);
        expect(await exec(["cat", "/proc/sys/kernel/random/boot_id"])).toBe(
          bootAfter,
        );
        await timed("shipped identity race seam", async () => {
          expect(
            JSON.parse(
              await exec([
                "node",
                "--input-type=module",
                "-e",
                identityRaceScript,
              ]),
            ),
          ).toEqual({
            cases: 7,
            exitedConverges: true,
            reuseFailsClosed: true,
          });
        });
        const marker = `LIFECYCLE_${runId}_${run}`;
        phase = "source and D1 marker";
        expect(source).toContain("VIBEEASY_E2E_INITIAL");
        await client.callTool("workspace.write", {
          project_id: projectId,
          path: "src/App.tsx",
          content: source.replace("VIBEEASY_E2E_INITIAL", marker),
        });
        await exec([
          "pnpm",
          "exec",
          "wrangler",
          "d1",
          "execute",
          "DB",
          "--local",
          "--persist-to=/workspace/.vibeeasy/d1",
          `--command=INSERT INTO notes(text) VALUES ('${marker}')`,
        ]);
        const firstDev = JSON.parse(
          await exec(["node", "-e", roleScript("dev")]),
        );
        checkpointAttempted = true;
        await timed("checkpoint quiesce and resume", async () => {
          expect(
            await client.callTool("workspace.checkpoint", {
              project_id: projectId,
              message: `Process lifecycle ${runId}`,
            }),
          ).toEqual({ checkpointed: true });
        });
        const checkpointSha = await exec(["git", "rev-parse", "HEAD"]);
        phase = "independent checkpoint pair verification";
        const pair = await world.postgres.currentDevelopmentCheckpoint(
          world.projectId,
        );
        expect(
          await world.cloudflare.inspectSourceObject(
            world.projectId,
            pair.source.objectKey,
          ),
        ).toEqual({ sizeBytes: pair.source.sizeBytes });
        expect(pair.checkpoint).toMatchObject({
          status: "ready",
          sourceBackupId: pair.source.id,
        });
        expect(pair.source.commitSha).toBe(checkpointSha);
        expect(pair.snapshot.status).toBe("ready");
        expect(pair.snapshot.sizeBytes).toBeGreaterThan(0);
        expect(
          field(
            await client.callTool("workspace.read", {
              project_id: projectId,
              path: "src/App.tsx",
            }),
            "content",
          ),
        ).toContain(marker);
        expect(
          await world.cloudflare.inspectSnapshot(
            world.projectId,
            pair.snapshot.objectKey,
            marker,
          ),
        ).toEqual({
          sha256: pair.snapshot.sha256,
          sizeBytes: pair.snapshot.sizeBytes,
          markerFound: true,
        });
        expect(await exec(["git", "rev-parse", "HEAD"])).toBe(checkpointSha);
        phase = "runtime resume verification";
        const nextDev = JSON.parse(
          await exec(["node", "-e", roleScript("dev")]),
        );
        expect(nextDev.token).not.toBe(firstDev.token);
        expect(nextDev.generation).toBe(firstDev.generation);
        const resumed = await client.callTool("workspace.ensure", {
          start_development_process: true,
          project_id: projectId,
        });
        expect(Object.hasOwn(resumed ?? {}, "preview_url")).toBe(false);
        expect(resumed).toMatchObject({
          workspace: { status: "ready" },
          preview: { status: "unknown" },
        });
        await world.browser.open(
          await world.dashboardPreview.url(oauth.identity(), projectId),
          marker,
        );
        await world.browser.close();
        expect(
          await exec([
            "curl",
            "--silent",
            "--show-error",
            "--fail-with-body",
            "--max-time",
            "10",
            "http://127.0.0.1:5173/api/database",
          ]),
        ).toContain('"count":1');
        console.info(
          "CLOUD_PROCESS_LIFECYCLE",
          JSON.stringify({
            runId,
            run,
            projectId,
            bootBefore,
            bootAfter,
            timings,
            checkpointSha,
            checkpointId: pair.checkpoint.id,
            snapshotId: pair.snapshot.id,
            passed: true,
          }),
        );
      } catch (error) {
        primary = error;
        // Observations only: never replay an uncertain checkpoint mutation.

        if (world.projectId && world.client) {
          await captureRoleIdentityDiagnostic(world.client, world.projectId);
        }

        const pair = world.projectId
          ? await world.postgres
              .currentDevelopmentCheckpoint(world.projectId)
              .catch(() => null)
          : null;
        console.error(
          "CLOUD_PROCESS_LIFECYCLE_FAILURE",
          JSON.stringify({
            runId,
            run,
            phase,
            timings,
            checkpointAttempted,
            sourceSha: pair?.source.commitSha,
            checkpointId: pair?.checkpoint.id,
            checkpointStatus: pair?.checkpoint.status,
            snapshotId: pair?.snapshot.id,
            snapshotStatus: pair?.snapshot.status,
          }),
        );
      } finally {
        // Preserve durable ownership if any provider cleanup/inspection is unknown.
        // The next repetition starts only after this entire cleanup succeeds.
        const errors = cleanupErrors;
        const attempt = async (action: () => Promise<void>) => {
          try {
            await action();
          } catch (error) {
            errors.push(error);
          }
        };
        await attempt(() => world.browser.close());
        await attempt(async () => {
          await world.client?.close();
        });
        await attempt(async () => {
          await world.cloudflare.cleanup(world.projectId);
          if (world.projectId) {
            await expect
              .poll(
                async () => {
                  const observation = await world.cloudflare.inspectDiagnostics(
                    world.projectId,
                  );
                  if (observation.error)
                    throw new Error("CLEANUP: compute observation unknown");
                  return observation.matchedInstance?.state ?? "absent";
                },
                { timeout: 30_000, interval: 1000 },
              )
              .toMatch(/^(absent|stopped|inactive)$/);
          }
        });
        if (projectCreateAttempted && !world.projectId)
          errors.push(
            new Error(
              "CLEANUP: Project creation outcome unknown; inspect intent before removing ownership",
            ),
          );
        if (errors.length === 0)
          await attempt(() =>
            world.postgres.cleanup({
              projectId: world.projectId,
              workspaceId: world.workspaceId,
              userEmail: world.userEmail,
            }),
          );
        await attempt(() => world.postgres.close());
        console.info(
          "CLOUD_PROCESS_CLEANUP",
          JSON.stringify({
            runId,
            run,
            projectId: world.projectId,
            verified: errors.length === 0,
            failures: errors.length,
          }),
        );
      }
      if (cleanupErrors.length)
        throw new AggregateError(
          primary === undefined ? cleanupErrors : [primary, ...cleanupErrors],
          "CLEANUP: process lifecycle cleanup failed; inspect retained ownership",
        );
      if (primary !== undefined) throw primary;
    }
  });
});
