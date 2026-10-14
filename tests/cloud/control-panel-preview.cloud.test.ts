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
import { fixturePreviewHost } from "../support/preview-host.js";
import { cloudTestConfig } from "./config.js";
import {
  boundLogTail,
  CloudAcceptanceWorld,
  redactSecrets,
} from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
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
    "Embedded preview acceptance requires the canonical deployed dashboard origin",
  );

describe("dashboard canonical Project preview", () => {
  it("provisions exact default App v1, verifies Working/D1/HMR and releases the checkpoint to Live", async () => {
    const release = new ProductionReleaseFixture(config);
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      undefined,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    let primary: unknown;
    let browserEvidence: (() => Promise<void>) | undefined;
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
          `Deployed Platform identity preflight returned HTTP ${identityResponse.status}; roll out the existing dashboard identity contract before preview acceptance`,
        );
      const identityContract = ControlPanelIdentitySchema.safeParse(
        await identityResponse.json(),
      );
      if (!identityContract.success)
        throw new Error(
          "Deployed Platform identity does not satisfy the existing scoped dashboard contract; roll out Task 160 before preview acceptance",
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
              timedOut: result.timed_out,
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
      const origin = `https://${fixturePreviewHost(projectId, getEnvironmentConfig("development").previewDomain, "prj-")}`;
      const page = await world.browser.newPage();
      const browserErrors: string[] = [];
      const previewResponses: {
        type: string;
        status: number;
        elapsedMs: number;
      }[] = [];
      const browserStarted = Date.now();
      page.on("pageerror", (error) => {
        if (browserErrors.length < 16)
          browserErrors.push(error.message.slice(0, 400));
      });
      page.on("console", (message) => {
        if (
          ["error", "warning"].includes(message.type()) &&
          browserErrors.length < 16
        )
          browserErrors.push(
            message
              .text()
              .replace(/https?:\/\/[^\s"'<>]+/g, (url) => {
                try {
                  return new URL(url).origin;
                } catch {
                  return "[url]";
                }
              })
              .slice(0, 400),
          );
      });
      page.on("requestfailed", (request) => {
        if (browserErrors.length < 16)
          browserErrors.push(
            `${request.resourceType()}: ${request.failure()?.errorText}`,
          );
      });
      browserEvidence = async () => {
        const frames = await Promise.all(
          page.frames().map(async (frame) => ({
            origin: new URL(frame.url()).origin,
            text: await frame
              .evaluate(() => document.body?.innerText.slice(0, 2000))
              .catch(() => "unavailable"),
          })),
        );
        console.error(
          "APP_BROWSER_EVIDENCE",
          redactSecrets(
            JSON.stringify({ frames, previewResponses, browserErrors }),
            [config.cloudflare.apiToken, config.databaseUrl],
          ),
        );
      };
      const assetResponses: { type: string; status: number }[] = [];
      page.on("response", (response) => {
        const type = response.request().resourceType();
        if (
          new URL(response.url()).origin === origin &&
          previewResponses.length < 64
        )
          previewResponses.push({
            type,
            status: response.status(),
            elapsedMs: Date.now() - browserStarted,
          });
        if (
          new URL(response.url()).origin === origin &&
          ["script", "stylesheet"].includes(type) &&
          assetResponses.length < 32
        )
          assetResponses.push({ type, status: response.status() });
      });
      await page.goto(dashboard);
      await page.getByLabel("Email").fill(identity.email);
      await page.getByLabel("Password").fill(identity.password);
      const signedIn = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/api/sign-in",
      );
      await page.getByRole("button", { name: "Login", exact: true }).click();
      const signInStatus = (await signedIn).status();
      const verified = await page.request.get(
        new URL("/api/identity", dashboard).toString(),
      );
      if (signInStatus !== 204 || verified.status() !== 200)
        throw new Error(
          `Dashboard session preflight failed: sign-in=${signInStatus}, identity=${verified.status()}`,
        );
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: `Overview ${world.runId}` }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Working", exact: true }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Live · Public" }).click();
      await browserExpect(
        page.getByText("Not published yet", { exact: true }),
      ).toBeVisible();
      await browserExpect(
        page.getByRole("button", { name: "Copy live link" }),
      ).toHaveCount(0);
      await page.getByRole("link", { name: "Working · Private" }).click();
      await browserExpect(page.getByText("Your app is resting")).toBeVisible();
      await browserExpect(
        page.locator('iframe[title="Working app"]'),
      ).toHaveCount(0);
      let dashboardEnsureRequests = 0;
      page.on("request", (request) => {
        if (
          new URL(request.url()).pathname ===
          `/api/projects/${projectId}/workspace/ensure`
        )
          dashboardEnsureRequests++;
      });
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
      report("Working bootstrap and reference feature");
      const previewResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          `/api/projects/${projectId}/workspace/preview-start`,
      );
      const workingStarted = Date.now();
      await page
        .getByRole("button", {
          name: "Refresh working app status",
          exact: true,
        })
        .click();
      await browserExpect(
        page.getByRole("button", { name: "Start preview", exact: true }),
      ).toBeEnabled();
      await page
        .getByRole("button", { name: "Start preview", exact: true })
        .click();
      const capabilityResponse = await previewResponse;
      expect(capabilityResponse.status()).toBe(200);
      expect(capabilityResponse.headers()["cache-control"]).toBe("no-store");
      expect(dashboardEnsureRequests).toBe(0);
      const iframe = page.locator('iframe[title="Working app"]');
      await browserExpect(iframe).toHaveAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms",
      );
      await browserExpect(iframe).toHaveAttribute(
        "referrerpolicy",
        "no-referrer",
      );
      const preview = await (await iframe.elementHandle())?.contentFrame();
      if (!preview) throw new Error("Working frame missing");
      // Bootstrap redirects and the App's ESM graph must finish navigation before UI assertions.
      await preview.waitForURL(`${origin}/`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      console.info(
        "APP_WORKING_NAVIGATION_TIMING",
        JSON.stringify({ elapsedMs: Date.now() - workingStarted }),
      );
      await browserExpect(
        page
          .frameLocator('iframe[title="Working app"]')
          .getByRole("heading", { name: "Notes", exact: true }),
      ).toBeVisible({ timeout: 10_000 });
      console.info(
        "APP_WORKING_LOAD_TIMING",
        JSON.stringify({ elapsedMs: Date.now() - workingStarted }),
      );
      expect(
        assetResponses.some((response) => response.type === "script"),
      ).toBe(true);
      expect(assetResponses.every((response) => response.status < 400)).toBe(
        true,
      );
      expect(new URL(preview.url()).pathname === "/").toBe(true);
      expect(
        await preview.evaluate(() => {
          try {
            void window.parent.document;
            return false;
          } catch {
            return true;
          }
        }),
      ).toBe(true);
      expect(
        await preview.evaluate(() => {
          try {
            if (!window.top) throw new Error("Top window missing");
            window.top.location.href = "https://attacker.invalid/escape";
            return false;
          } catch {
            return true;
          }
        }),
      ).toBe(true);
      expect(new URL(page.url()).origin).toBe(new URL(dashboard).origin);
      const html = await page.request.get(origin);
      expect(html.headers()["content-security-policy"]).toContain(
        `frame-ancestors ${getEnvironmentConfig("development").dashboardUrl}`,
      );
      const denied = await world.browser.newPage();
      // Supply the actual authorized provider HTML: cross-site SameSite cookie denial
      // alone must not satisfy the framing proof.
      await denied.route(`${origin}/`, (route) =>
        route.fulfill({ response: html }),
      );
      try {
        await denied.route("https://attacker.invalid/", (route) =>
          route.fulfill({
            contentType: "text/html",
            body: `<iframe src="${origin}"></iframe>`,
          }),
        );
        const violation = denied.waitForEvent("console", {
          predicate: (message) => message.text().includes("frame-ancestors"),
          timeout: 5_000,
        });
        await denied.goto("https://attacker.invalid/");
        await violation;
        await browserExpect(
          denied
            .frameLocator("iframe")
            .getByRole("heading", { name: "Notes", exact: true }),
        ).toHaveCount(0);
      } finally {
        await denied.close();
      }
      // Edit through the real existing source primitive; retain document identity to prove HMR.
      await preview.evaluate(() => {
        (window as unknown as { task261Document: boolean }).task261Document =
          true;
      });
      const note = `Working ${world.runId}`;
      expect((await page.request.get(`${origin}/health`)).status()).toBe(200);
      await preview.getByLabel("What’s on your mind?").fill(note);
      await preview
        .getByRole("button", { name: "Add note", exact: true })
        .click();
      await browserExpect(
        preview.getByRole("listitem").filter({ hasText: note }),
      ).toBeVisible();
      await preview
        .getByRole("button", { name: "Refresh notes", exact: true })
        .click();
      await browserExpect(
        preview.getByRole("listitem").filter({ hasText: note }),
      ).toBeVisible();
      expect(
        (
          await (await page.request.get(`${origin}/api/notes`)).json()
        ).notes.some((row: { text: string }) => row.text === note),
      ).toBe(true);
      await world.client.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/client/features/notes/notes.tsx",
        old_text: "A little space for your ideas.",
        new_text: `App HMR ${world.runId}`,
      });
      await browserExpect(
        preview.getByRole("heading", {
          name: `App HMR ${world.runId}`,
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await preview.evaluate(
          () =>
            (window as unknown as { task261Document: boolean }).task261Document,
        ),
      ).toBe(true);
      const cookies = await page.context().cookies(origin);
      expect(
        cookies.some((cookie) => cookie.name.includes("better-auth")),
      ).toBe(false);
      expect(
        cookies.some(
          (cookie) =>
            cookie.name === "__Host-ve_preview" &&
            cookie.httpOnly &&
            cookie.secure,
        ),
      ).toBe(true);
      expect(
        await page.evaluate(
          () =>
            Object.values(localStorage).join("").includes("/s/") ||
            Object.values(sessionStorage).join("").includes("/s/"),
        ),
      ).toBe(false);
      expect(await page.locator("body").innerText()).not.toContain("/s/");
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Projects", exact: true })
        .click();
      await browserExpect(iframe).toHaveCount(0);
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
      await browserEvidence?.().catch(() => undefined);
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
