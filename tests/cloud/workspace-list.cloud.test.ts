import { describe, expect, it } from "vitest";
import { LIST_DIRECTORY_SCRIPT } from "../../apps/platform/src/sandbox/directory-list-script.js";
import {
  MAX_LIST_BYTES,
  MAX_LIST_ENTRIES,
  parseId,
  WorkspaceListResultSchema,
} from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudOAuthFlow } from "./oauth.js";

const config = cloudTestConfig();

describe("real Sandbox shallow directory producer", () => {
  it("bounds the exact producer on the deployed argv process path without requiring rollout", async () => {
    const runId = createRunId();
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
        world.userEmail = oauth.email;
        world.workspaceId = (
          await world.postgres.personalWorkspace(oauth.email)
        ).internalId;
        const signedIn = await fetch(
          new URL("/api/auth/sign-in/email", config.authUrl),
          {
            method: "POST",
            headers: {
              Origin: config.authUrl,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              email: oauth.email,
              password: oauth.password,
            }),
          },
        );
        expect(signedIn.status).toBe(200);
        const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
        if (!cookie) throw new Error("Provider fixture session missing");
        const rest = async (
          path: string,
          body?: unknown,
        ): Promise<Record<string, unknown>> => {
          const response = await fetch(new URL(path, config.platformUrl), {
            method: body === undefined ? "GET" : "POST",
            headers: {
              Cookie: cookie,
              Origin: new URL(config.platformUrl).origin,
              "Sec-Fetch-Site": "same-origin",
              "Content-Type": "application/json",
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          if (!response.ok)
            throw new Error(
              `Provider fixture REST request failed: ${response.status}`,
            );
          return (await response.json()) as Record<string, unknown>;
        };
        const created = await rest("/v1/control-panel/projects", {
          name: `Listing ${runId}`,
          template: "app",
          database_enabled: true,
        });
        if (typeof created.id !== "string")
          throw new Error("Project ID missing");
        const project_id = created.id;
        world.projectId = parseId("project", project_id);
        const exec = (argv: string[]) =>
          rest(`/v1/projects/${project_id}/workspace/exec`, { argv });
        const list = async (path = "") => {
          const output = await exec([
            "node",
            "-e",
            LIST_DIRECTORY_SCRIPT,
            "/workspace/project",
            path,
            String(MAX_LIST_ENTRIES),
            String(MAX_LIST_BYTES),
          ]);
          expect(output).toMatchObject({
            exit_code: 0,
            command_status: "exited",
            truncated: false,
          });
          expect(Buffer.byteLength(String(output.stdout))).toBeLessThanOrEqual(
            MAX_LIST_BYTES,
          );
          return WorkspaceListResultSchema.parse(
            JSON.parse(String(output.stdout)),
          );
        };
        // workspace.exec performs cold source preparation on the actual provider.
        const root = await list();
        expect(root.truncated).toBe(false);
        expect(
          root.files.some(
            (file) => file.path === "node_modules" && file.is_dir,
          ),
        ).toBe(true);
        expect(root.files.every((file) => !file.path.includes("/"))).toBe(true);
        const src = await list("src");
        const file = src.files.find((file) => !file.is_dir);
        if (!file) throw new Error("Starter source file missing");
        const read = await fetch(
          new URL(
            `/v1/projects/${project_id}/workspace/files?path=${encodeURIComponent(file.path)}`,
            config.platformUrl,
          ),
          { headers: { Cookie: cookie } },
        );
        expect(read.status).toBe(200);
        expect((await read.text()).length).toBeGreaterThan(0);
        const fixture = `.list-${runId}`;
        const setup = await exec([
          "node",
          "-e",
          `const fs=require('node:fs');const p=process.argv[1];fs.mkdirSync(p);fs.mkdirSync(p+'/empty');fs.mkdirSync(p+'/wide');fs.symlinkSync('/etc',p+'/escape');for(let i=0;i<201;i++)fs.writeFileSync(p+'/wide/'+i+'世'.repeat(60)+'.txt','');`,
          fixture,
        ]);
        expect(setup.exit_code).toBe(0);
        expect(await list(`${fixture}/empty`)).toEqual({
          files: [],
          truncated: false,
        });
        const wide = await list(`${fixture}/wide`);
        expect(wide.truncated).toBe(true);
        expect(wide.files.length).toBeLessThanOrEqual(MAX_LIST_ENTRIES);
        for (const path of [`${fixture}/missing`, `${fixture}/escape`]) {
          const output = await exec([
            "node",
            "-e",
            LIST_DIRECTORY_SCRIPT,
            "/workspace/project",
            path,
            String(MAX_LIST_ENTRIES),
            String(MAX_LIST_BYTES),
          ]);
          expect(output.exit_code).not.toBe(0);
          expect(output.stdout).toBe("");
          expect(String(output.stderr)).not.toContain("/workspace");
        }
        console.info(
          JSON.stringify({
            rootEntries: root.files.length,
            rootBytes: Buffer.byteLength(JSON.stringify(root)),
            wideEntries: wide.files.length,
            wideBytes: Buffer.byteLength(JSON.stringify(wide)),
          }),
        );
      },
      runId,
    );
  });
});
