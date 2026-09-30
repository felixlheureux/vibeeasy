import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const config = cloudTestConfig();

function field(result: Record<string, unknown>, name: string): string {
  const value = result[name];
  if (typeof value !== "string") throw new Error(`PRODUCT: expected ${name}`);
  return value;
}

describe("real-cloud Project development DB recovery", () => {
  it("restores exactly the checkpointed source and local D1 state after physical replacement", async () => {
    const runId = createRunId();
    let phase = "setup";
    try {
      await CloudAcceptanceWorld.run(
        config,
        async (world) => {
          const oauth = await CloudOAuthFlow.create(config.authUrl, runId);
          world.client = await CloudMcpClient.authorize(
            config.platformUrl,
            oauth,
          );
          world.userEmail = oauth.identity().email;
          const ownership = await world.postgres.createPersonalWorkspace(
            world.userEmail,
            runId,
          );
          world.workspaceId = ownership.internalId;
          const client = world.client;
          const created = await client.callTool("projects.create", {
            workspace_id: ownership.publicId,
            name: `D1 recovery ${runId}`,
            template: "starter",
            idempotency_key: crypto.randomUUID(),
          });
          const projectId = field(created, "id");
          world.projectId = parseId("project", projectId);
          world.github = await GitHubRepositoryFixture.connect(
            config.github,
            `project-${world.projectId}`,
          );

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

          phase = "initial ensure";
          const first = await client.callTool("workspace.ensure", {
            project_id: projectId,
          });
          expect(first).toMatchObject({ workspace: { status: "ready" } });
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
          const originalServer = await read("src/server/index.ts");
          const markerA = `RESTORED_${runId}`;
          const markerB = `DIRTY_${runId}`;
          await write(
            "src/App.tsx",
            originalApp.replace("VIBEEASY_E2E_INITIAL", markerA),
          );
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
app.get("/api/recovery-schema", async (c) => {
  const result = await c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
  return c.json({ tables: result.results });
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
          console.log(
            "CLOUD_D1_PROCESS_BEFORE",
            (await exec(["ps", "-eo", "pid,ppid,pgid,sid,comm,args"]))
              .split("\n")
              .filter((line) => /vite|pnpm/.test(line))
              .join("\n"),
          );
          await client.callTool("workspace.ensure", { project_id: projectId });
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
          console.log(
            "CLOUD_D1_PROCESS_DIAGNOSTIC",
            await exec([
              "node",
              "-e",
              'const fs=require("node:fs");for(const pid of fs.readdirSync("/proc").filter(x=>/^\\d+$/.test(x))){try{const cmd=fs.readFileSync("/proc/"+pid+"/cmdline","utf8").replaceAll("\\0"," ");if(!/(?:vite|pnpm)/.test(cmd))continue;const env=fs.readFileSync("/proc/"+pid+"/environ","utf8").split("\\0").find(x=>x.startsWith("VIBEEASY_D1_PERSIST_PATH="));console.log(pid,cmd.slice(0,160),env??"no D1 path")}catch{}}',
            ]),
          );
          console.log(
            "CLOUD_D1_FILES",
            await exec([
              "find",
              "/workspace/.vibeeasy/d1",
              "-maxdepth",
              "8",
              "-type",
              "f",
            ]),
          );
          console.log(
            "CLOUD_D1_SCHEMA",
            await exec([
              "curl",
              "--silent",
              "--show-error",
              "--fail-with-body",
              "http://127.0.0.1:5173/api/recovery-schema",
            ]),
          );
          expect((await endpoint("GET")).values).toEqual([]);
          await endpoint("POST", { text: markerA, n: Number.MAX_SAFE_INTEGER });
          await endpoint("POST", {
            text: `${markerA}_negative`,
            n: Number.MIN_SAFE_INTEGER,
          });
          expect((await endpoint("GET")).values).toEqual([
            { text: markerA, n: Number.MAX_SAFE_INTEGER },
            { text: `${markerA}_negative`, n: Number.MIN_SAFE_INTEGER },
          ]);

          phase = "checkpoint";
          await client.callTool("workspace.checkpoint", {
            project_id: projectId,
            message: `D1 recovery ${runId}`,
          });
          const checkpointSha = await world.github.branchSha();
          expect(
            await exec([
              "git",
              "-C",
              "/workspace/project",
              "rev-parse",
              "HEAD",
            ]),
          ).toBe(checkpointSha);
          await write(
            "src/App.tsx",
            (await read("src/App.tsx")).replace(markerA, markerB),
          );
          await endpoint("POST", { text: markerB, n: 7 });
          const bootBefore = await exec([
            "cat",
            "/proc/sys/kernel/random/boot_id",
          ]);
          const sentinel = `/tmp/vibeeasy-db-recovery-${runId}`;
          await exec(["touch", sentinel]);

          phase = "physical replacement and restore";
          await world.cloudflare.destroyPhysicalState(world.projectId);
          const recovered = await client.callTool("workspace.ensure", {
            project_id: projectId,
          });
          expect(recovered).toMatchObject({ workspace: { status: "ready" } });
          expect(
            await exec(["cat", "/proc/sys/kernel/random/boot_id"]),
          ).not.toBe(bootBefore);
          await exec(["test", "!", "-e", sentinel]);
          expect(
            await exec([
              "git",
              "-C",
              "/workspace/project",
              "rev-parse",
              "HEAD",
            ]),
          ).toBe(checkpointSha);
          const restoredApp = await read("src/App.tsx");
          expect(restoredApp).toContain(markerA);
          expect(restoredApp).not.toContain(markerB);
          expect((await endpoint("GET")).values).toEqual([
            { text: markerA, n: Number.MAX_SAFE_INTEGER },
            { text: `${markerA}_negative`, n: Number.MIN_SAFE_INTEGER },
          ]);
          console.info(
            "CLOUD_DEVELOPMENT_DB_RECOVERY",
            JSON.stringify({
              runId,
              checkpointSha,
              physicalReplacement: true,
              sourceAndDbRestored: true,
            }),
          );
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
