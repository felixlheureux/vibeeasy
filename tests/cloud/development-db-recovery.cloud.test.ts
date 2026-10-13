import { describe, expect, it } from "vitest";
import {
  CodeOutlineResultSchema,
  parseId,
  WorkspaceListResultSchema,
} from "../../packages/contracts/src/index.js";
import { prepareBasicTestApplication } from "./basic-test-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import { captureRoleIdentityDiagnostic } from "./role-diagnostics.js";

const config = cloudTestConfig();
// Bounded regression sample, not a statistical reliability claim.
const recoveryCycles = 3;

function field(result: Record<string, unknown>, name: string): string {
  const value = result[name];
  if (typeof value !== "string") throw new Error(`PRODUCT: expected ${name}`);
  return value;
}

describe("real-cloud Project development DB recovery", () => {
  it("restores exactly the checkpointed source and local D1 state across three physical replacements of the same Project", async () => {
    const runId = createRunId();
    let phase = "setup";
    try {
      await new CloudflareFixture(config.cloudflare).verifyNativeTarget();
      await CloudAcceptanceWorld.run(
        config,
        async (world) => {
          const oauth = await CloudOAuthFlow.create(
            config.authUrl,
            runId,
            world.postgres,
            (email) => {
              world.userEmail = email;
            },
          );
          const ownership = await world.postgres.personalWorkspace(oauth.email);
          world.workspaceId = ownership.internalId;
          world.client = await CloudMcpClient.authorize(
            config.platformUrl,
            oauth,
          );
          const client = world.client;
          // Load advertised output schemas so the real SDK validates each reply.
          expect((await client.listTools()).map((tool) => tool.name)).toContain(
            "workspace.exec",
          );
          const created = await createDashboardProject(
            config.platformUrl,
            oauth.identity().sessionCookie,
            {
              // Supported Basic; the explicit observation/recovery application is authored below.
              template: "basic",
              name: `D1 recovery ${runId}`,
            },
          );
          const projectId = field(created, "id");
          world.projectId = parseId("project", projectId);
          await prepareBasicTestApplication(client, projectId);

          const exec = async (argv: string[]) => {
            const result = await client.callTool("workspace.exec", {
              project_id: projectId,
              argv,
            });
            expect(result).toMatchObject({
              exit_code: 0,
              timed_out: false,
              execution_outcome: "completed",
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
          const write = async (path: string, content: string) =>
            client.callTool("workspace.write", {
              project_id: projectId,
              path,
              content,
            });
          const endpoint = async (method: "GET" | "POST", body?: object) => {
            const argv = [
              "curl",
              "--silent",
              "--show-error",
              "--max-time",
              "10",
              "--write-out",
              "\\n%{http_code}",
              "-X",
              method,
            ];
            if (body)
              argv.push(
                "-H",
                "content-type: application/json",
                "--data-binary",
                JSON.stringify(body),
              );
            argv.push("http://127.0.0.1:5173/api/recovery");
            const output = await exec(argv);
            const separator = output.lastIndexOf("\n");
            const status = output.slice(separator + 1);
            if (status !== "200") {
              let devLogs = "";
              try {
                const logs = await client.callTool("workspace.logs", {
                  project_id: projectId,
                });
                devLogs =
                  typeof logs.stderr === "string"
                    ? logs.stderr.slice(-1_200)
                    : "";
              } catch {
                // Preserve the HTTP failure if log observation is unavailable.
              }
              throw new Error(
                `PRODUCT: recovery endpoint returned HTTP ${status}: ${output.slice(0, Math.min(separator, 512))}; dev stderr: ${devLogs}`,
              );
            }
            return JSON.parse(output.slice(0, separator)) as {
              values: Array<{ text: string; n: number }>;
            };
          };

          phase = "cold observation and transparent source recovery";
          expect(
            await client.callTool("workspace.status", {
              project_id: projectId,
            }),
          ).toMatchObject({ workspace: { status: "cold" } });
          expect(await read("package.json")).toContain('"dev"');
          const listing = WorkspaceListResultSchema.parse(
            await client.callTool("workspace.list", { project_id: projectId }),
          );
          expect(
            listing.files.some((file) => file.path === "package.json"),
          ).toBe(true);
          phase = "initial ensure";
          const first = await client.callTool("workspace.ensure", {
            start_development_process: true,
            project_id: projectId,
          });
          expect(first).toMatchObject({ workspace: { status: "ready" } });
          expect(await read("vite.config.ts")).toContain(
            "VIBEEASY_D1_PERSIST_PATH",
          );
          expect(
            await exec([
              "curl",
              "--silent",
              "--show-error",
              "--fail-with-body",
              "http://127.0.0.1:5173/api/database",
            ]),
          ).toContain('"status":"ok"');
          const originalApp = await read("src/App.tsx");
          expect(originalApp).toContain("VIBEEASY_E2E_INITIAL");
          const originalServer = await read("src/server/index.ts");
          await write(
            "migrations/0001_recovery.sql",
            "CREATE TABLE recovery (id INTEGER PRIMARY KEY, text TEXT NOT NULL, n INTEGER NOT NULL);\n",
          );
          await write(
            "src/server/index.ts",
            originalServer.replace(
              "export default app;",
              `
app.get("/api/recovery", async (c) => {
  const result = await c.env.DB.prepare("SELECT text, n FROM recovery ORDER BY id").all();
  return c.json({ values: result.results });
});
app.post("/api/recovery", async (c) => {
  const body = await c.req.json<{ text: string; n: number }>();
  await c.env.DB.prepare("INSERT INTO recovery (text, n) VALUES (?, ?)").bind(body.text, body.n).run();
  return c.json({ ok: true });
});
export default app;`,
            ),
          );
          phase = "migrate and write through env.DB";
          await client
            .callTool("workspace.ensure", {
              start_development_process: true,
              project_id: projectId,
            })
            .catch(async (error) => {
              await captureRoleIdentityDiagnostic(
                client,
                parseId("project", projectId),
              );
              throw error;
            });
          expect(await read("migrations/0001_recovery.sql")).toContain(
            "CREATE TABLE recovery",
          );
          expect(
            await exec([
              "pnpm",
              "exec",
              "wrangler",
              "d1",
              "execute",
              "DB",
              "--local",
              "--persist-to=/workspace/.vibeeasy/d1",
              "--command=SELECT name FROM sqlite_master WHERE name='recovery'",
            ]),
          ).toContain("recovery");
          expect((await endpoint("GET")).values).toEqual([]);
          const retainedRows: Array<{ text: string; n: number }> = [];
          let priorCheckpointSha: string | undefined;
          for (let cycle = 1; cycle <= recoveryCycles; cycle++) {
            const markerA = `RESTORED_${runId}_${cycle}`;
            const markerB = `DIRTY_${runId}_${cycle}`;
            phase = `cycle ${cycle}: durable source and DB marker`;
            await write(
              "src/App.tsx",
              originalApp.replace("VIBEEASY_E2E_INITIAL", markerA),
            );
            const rows = [
              { text: markerA, n: Number.MAX_SAFE_INTEGER },
              { text: `${markerA}_negative`, n: Number.MIN_SAFE_INTEGER },
            ];
            for (const row of rows) await endpoint("POST", row);
            retainedRows.push(...rows);
            expect((await endpoint("GET")).values).toEqual(retainedRows);

            phase = `cycle ${cycle}: settled edit conflicts preserve compute`;
            const conflictSource = `${markerA}\n${markerA}\n`;
            await write("src/recovery-conflict.txt", conflictSource);
            const conflictBoot = await exec([
              "cat",
              "/proc/sys/kernel/random/boot_id",
            ]);
            for (const [oldText, code] of [
              ["missing recovery context", "edit.context_not_found"],
              [markerA, "edit.context_ambiguous"],
            ]) {
              await expect(
                client.callTool("workspace.edit", {
                  project_id: projectId,
                  path: "src/recovery-conflict.txt",
                  old_text: oldText,
                  new_text: "must not replace retained bytes",
                }),
              ).rejects.toThrow(code);
              expect(await read("src/recovery-conflict.txt")).toBe(
                conflictSource,
              );
              expect(
                await exec(["cat", "/proc/sys/kernel/random/boot_id"]),
              ).toBe(conflictBoot);
            }

            phase = `cycle ${cycle}: checkpoint`;
            expect(
              await client.callTool("workspace.checkpoint", {
                project_id: projectId,
                message: `D1 recovery ${runId} cycle ${cycle}`,
              }),
            ).toEqual({ checkpointed: true });
            const checkpointSha = (
              await world.postgres.currentDevelopmentCheckpoint(world.projectId)
            ).source.commitSha;
            expect(checkpointSha).not.toBe(priorCheckpointSha);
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
            ).toContain(markerA);
            expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
              checkpointSha,
            );

            phase = `cycle ${cycle}: ephemeral changes`;
            await write(
              "src/App.tsx",
              (await read("src/App.tsx")).replace(markerA, markerB),
            );
            await endpoint("POST", { text: markerB, n: -cycle });
            expect((await endpoint("GET")).values).toEqual([
              ...retainedRows,
              { text: markerB, n: -cycle },
            ]);
            const bootBefore = await exec([
              "cat",
              "/proc/sys/kernel/random/boot_id",
            ]);
            const sentinel = `/tmp/vibeeasy-db-recovery-${runId}-${cycle}`;
            await exec(["touch", sentinel]);

            phase = `cycle ${cycle}: physical replacement and restore`;
            await world.cloudflare.destroyPhysicalState(world.projectId);
            expect(
              await client.callTool("workspace.ensure", {
                start_development_process: true,
                project_id: projectId,
              }),
            ).toMatchObject({ workspace: { status: "ready" } });
            const bootAfter = await exec([
              "cat",
              "/proc/sys/kernel/random/boot_id",
            ]);
            expect(bootAfter).not.toBe(bootBefore);
            await exec(["test", "!", "-e", sentinel]);
            expect(await exec(["git", "rev-parse", "HEAD"])).toBe(
              checkpointSha,
            );
            expect(await exec(["git", "status", "--porcelain"])).toBe("");
            const restoredApp = await read("src/App.tsx");
            expect(restoredApp).toContain(markerA);
            expect(restoredApp).not.toContain(markerB);
            expect((await endpoint("GET")).values).toEqual(retainedRows);
            expect(
              (
                await world.postgres.currentDevelopmentCheckpoint(
                  world.projectId,
                )
              ).checkpoint.id,
            ).toBe(pair.checkpoint.id);

            phase = `cycle ${cycle}: semantics then source and build`;
            const outline = CodeOutlineResultSchema.parse(
              await client.callTool("code.outline", {
                project_id: projectId,
                path: "src/App.tsx",
              }),
            );
            expect(outline.symbols.length).toBeGreaterThan(0);
            expect(await read("src/App.tsx")).toBe(restoredApp);
            await exec(["pnpm", "typecheck"]);
            await exec(["pnpm", "build"]);

            phase = `cycle ${cycle}: real preview`;
            const ensured = await client.callTool("workspace.ensure", {
              start_development_process: true,
              project_id: projectId,
            });
            expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
            expect(ensured.preview).toMatchObject({ status: "unknown" });
            await world.browser.open(
              await world.dashboardPreview.url(oauth.identity(), projectId),
              markerA,
            );
            await world.browser.close();
            console.info(
              "CLOUD_DEVELOPMENT_DB_RECOVERY",
              JSON.stringify({
                runId,
                cycle,
                projectId,
                checkpointSha,
                checkpointId: pair.checkpoint.id,
                snapshotId: pair.snapshot.id,
                bootBefore,
                bootAfter,
                physicalReplacement: true,
                sourceAndDbRestored: true,
              }),
            );
            priorCheckpointSha = checkpointSha;
          }
        },
        runId,
      );
    } catch (error) {
      console.error(
        "CLOUD_DEVELOPMENT_DB_RECOVERY_FAILURE",
        JSON.stringify({ runId, phase }),
      );
      throw error;
    }
  });
});
