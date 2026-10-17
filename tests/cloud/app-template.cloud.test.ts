import { randomBytes } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  ControlPanelIdentitySchema,
  DeploymentResourceSchema,
  ProductionResourceSchema,
  parseProjectId,
  productionApplicationUrl,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
  templateSource,
} from "../../apps/platform/src/projects/templates/registry.js";
import { openSignup, signup } from "./app-auth-browser.js";
import { cloudTestConfig } from "./config.js";
import {
  boundLogTail,
  CloudAcceptanceWorld,
  redactSecrets,
} from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { nativeAppAuthScript } from "./native-app-auth.js";
import { verifyNativeBrowser } from "./native-browser.js";
import { verifyNativeScript } from "./native-verification.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";

const config = cloudTestConfig();
const dashboard = getEnvironmentConfig("development").dashboardUrl;
if (
  process.env.VIBEEASY_DASHBOARD_TEST_URL &&
  process.env.VIBEEASY_DASHBOARD_TEST_URL !== dashboard
)
  throw new Error(
    "Embedded App acceptance requires the canonical deployed dashboard origin",
  );

describe("dashboard canonical Project source and Live", () => {
  it("provisions exact default App v1, verifies Working/D1/HMR and releases the checkpoint to Live", async () => {
    const release = new ProductionReleaseFixture(config);
    await release.connect();
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      undefined,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    let primary: unknown;
    let phase = "preflight";
    const report = (next: string) => {
      phase = next;
      console.info(
        "APP_TEMPLATE_PHASE",
        JSON.stringify({ phase, projectId: world.projectId }),
      );
    };
    try {
      await release.preflight();
      await world.cloudflare.verifyNativeTarget();
      report("OAuth and public creation");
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
      world.userEmail = identity.email;
      // Fail before provider provisioning if the deployed shared contract is behind the browser.
      const identityResponse = await fetch(
        new URL("/v1/control-panel/identity", config.platformUrl),
        {
          headers: { Cookie: identity.sessionCookie },
        },
      );
      if (identityResponse.status !== 200)
        throw new Error(
          `Deployed Platform identity preflight returned HTTP ${identityResponse.status}; roll out the existing dashboard identity contract before App acceptance`,
        );
      const identityContract = ControlPanelIdentitySchema.safeParse(
        await identityResponse.json(),
      );
      if (!identityContract.success)
        throw new Error(
          "Deployed Platform identity does not satisfy the existing scoped dashboard contract; roll out Task 160 before App acceptance",
        );
      const ownership = await world.postgres.personalWorkspace(identity.email);
      world.workspaceId = ownership.internalId;
      const created = await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        {
          name: `Overview ${world.runId}`,
        },
      );
      const projectId = String(created.id);
      world.projectId = parseProjectId(projectId);
      await release.recordProjects([world.projectId]);
      const selected = await release.db.query.projects.findFirst({
        where: eq(schema.projects.id, world.projectId),
      });
      expect(selected?.templateVersionId).toBe(APP_VERSION_ID);
      expect(
        await createDashboardProject(
          config.platformUrl,
          oauth.identity().sessionCookie,
          {
            name: `Overview ${world.runId}`,
          },
        ),
      ).toEqual(created);
      const exec = async (argv: string[]) => {
        const started = Date.now();
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv,
        });
        if (result.execution_outcome !== "completed" || result.exit_code !== 0)
          console.error(
            "APP_EXEC_EVIDENCE",
            JSON.stringify({
              phase,
              elapsedMs: Date.now() - started,
              command: argv.slice(0, 2),
              outcome: result.execution_outcome,
              exitCode: result.exit_code,
              commandStatus: result.command_status,
              truncated: result.truncated,
              output: boundLogTail(
                redactSecrets(
                  `${String(result.stdout)}\n${String(result.stderr)}`,
                  [config.cloudflare.apiToken, config.databaseUrl],
                ),
                80,
                12_000,
              ),
            }),
          );
        expect(result.execution_outcome).toBe("completed");
        expect(result.exit_code).toBe(0);
        return String(result.stdout);
      };
      const page = await world.browser.newPage();
      await page.goto(dashboard);
      await page.getByLabel("Email").fill(identity.email);
      await page
        .getByLabel("Password", { exact: true })
        .fill(identity.password);
      await page.getByRole("button", { name: "Login", exact: true }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: created.name, exact: true }).click();
      await browserExpect(
        page.getByRole("heading", {
          name: "Development workspace",
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Live · Public" }).click();
      await browserExpect(
        page.getByText("Not published yet", { exact: true }),
      ).toBeVisible();
      await browserExpect(
        page.getByRole("button", { name: "Copy live link" }),
      ).toHaveCount(0);
      await browserExpect(page.locator("iframe")).toHaveCount(0);
      expect(
        await client.callTool("workspace.status", { project_id: projectId }),
      ).toMatchObject({ workspace: { status: "cold" } });
      report("workspace hydration");
      const ensured = await world.client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });
      expect(ensured).toMatchObject({ workspace: { status: "ready" } });
      expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
      report("exact initial source and generated check");
      expect((await exec(["git", "rev-parse", "HEAD"])).trim()).toBe(
        APP_INITIAL_SHA,
      );
      expect(
        (
          await exec(["git", "status", "--porcelain", "--untracked-files=all"])
        ).trim(),
      ).toBe("");
      expect((await exec(["git", "remote"])).trim()).toBe("");
      // Compare every retained source byte through the public command path, not authoring files.
      const hashes = Object.entries(
        templateSource(APP_VERSION_ID, APP_SOURCE_REF).files,
      );
      const { createHash } = await import("node:crypto");
      const expected = hashes.map(([path, content]) => [
        path,
        createHash("sha256").update(content).digest("hex"),
      ]);
      expect(
        (
          await exec([
            "node",
            "-e",
            `const fs=require('node:fs'),crypto=require('node:crypto');const expected=${JSON.stringify(expected)};for(const [path,hash] of expected){if(crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex')!==hash)throw Error('App source mismatch')}console.log('exact App manifest verified')`,
          ])
        ).trim(),
      ).toBe("exact App manifest verified");
      const checkStarted = Date.now();
      await exec(["pnpm", "check"]);
      console.info(
        "APP_CHECK_TIMING",
        JSON.stringify({ elapsedMs: Date.now() - checkStarted }),
      );
      report("native App auth, notes and local HMR");
      const user = {
        email: `native-${world.runId}@example.invalid`,
        password: randomBytes(24).toString("base64url"),
      };
      const note = `Working ${world.runId}`;
      await verifyNativeScript(
        client,
        projectId,
        nativeAppAuthScript(user, note),
      );
      await verifyNativeBrowser(
        client,
        projectId,
        `
import {login} from './tests/cloud/app-auth-browser.ts';
await page.goto('http://127.0.0.1:5173'); await login(page,${JSON.stringify(user)});
await page.getByRole('button',{name:'Refresh notes',exact:true}).click();
await expect(page.getByRole('listitem').filter({hasText:${JSON.stringify(note)}})).toBeVisible();
expect((await (await page.request.get('http://127.0.0.1:5173/api/notes')).json()).notes.some(row=>row.text===${JSON.stringify(note)})).toBe(true);
await page.evaluate(()=>Object.assign(globalThis,{task261Document:true}));
const path='src/client/features/notes/notes.tsx';
const source=await readFile(path,'utf8');
expect(source.split('A little space for your ideas.')).toHaveLength(2);
await writeFile(path,source.replace('A little space for your ideas.',${JSON.stringify(`App HMR ${world.runId}`)}));
await expect(page.getByRole('heading',{name:${JSON.stringify(`App HMR ${world.runId}`)},exact:true})).toBeVisible();
expect(await page.evaluate(()=>globalThis.task261Document)).toBe(true);
`,
      );
      report("explicit checkpoint and release");
      await world.client.callTool("workspace.checkpoint", {
        project_id: projectId,
        message: `App acceptance ${world.runId}`,
      });
      const production = async () =>
        ProductionResourceSchema.parse(
          await client.callTool("production.inspect", {
            project_id: projectId,
          }),
        );
      const desired = (await production()).desired;
      if (!desired)
        throw new Error("PRODUCT: App checkpoint has no desired release");
      await expect
        .poll(
          async () =>
            DeploymentResourceSchema.parse(
              await client.callTool("deployments.inspect", {
                project_id: projectId,
                deployment_id: desired.id,
              }),
            ).status,
          { timeout: 600_000, interval: 1000 },
        )
        .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
      expect((await production()).current?.id).toBe(desired.id);
      const url = (await production()).production_url;
      expect(url).toBe(
        productionApplicationUrl(
          projectId,
          getEnvironmentConfig("development").appsDomain,
        ),
      );
      if (!url) throw new Error("PRODUCT: App Live URL missing");
      await expect
        .poll(
          async () => {
            const response = await fetch(`${url}/health`, {
              signal: AbortSignal.timeout(15_000),
            });
            await response.body?.cancel();
            return response.status;
          },
          { timeout: 120_000, interval: 1000 },
        )
        .toBe(200);
      report("Live reference feature");
      const live = await world.browser.newPage();
      await live.goto(url);
      await openSignup(live);
      await signup(live, {
        email: `live-${world.runId}@example.invalid`,
        password: randomBytes(24).toString("base64url"),
      });
      await browserExpect(
        live.getByRole("heading", {
          name: `App HMR ${world.runId}`,
          exact: true,
        }),
      ).toBeVisible();
      await browserExpect(
        live.getByText("No notes yet. Add your first thought above."),
      ).toBeVisible();
      const liveNote = `Live ${world.runId}`;
      await live.getByLabel("What’s on your mind?").fill(liveNote);
      await live.getByRole("button", { name: "Add note", exact: true }).click();
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: liveNote }),
      ).toBeVisible();
      await live.reload();
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: liveNote }),
      ).toBeVisible();
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: note }),
      ).toHaveCount(0);
      const inventory = await release.inventory(world.projectId);
      expect(inventory.releases[0]?.sourceCheckpointId).toBe(
        (await world.postgres.currentDevelopmentCheckpoint(world.projectId))
          .checkpoint.id,
      );
      console.info(
        "APP_TEMPLATE_ACCEPTANCE",
        JSON.stringify({
          projectId,
          deploymentId: desired.id,
          working: true,
          hmr: true,
          live: true,
        }),
      );
      await page.close();
      await live.close();
    } catch (error) {
      primary = error;
      console.error(
        "APP_TEMPLATE_FAILURE",
        JSON.stringify({ phase, projectId: world.projectId }),
      );
      throw error;
    } finally {
      try {
        await world.dispose(primary);
      } finally {
        await release.close();
      }
    }
  });
});
