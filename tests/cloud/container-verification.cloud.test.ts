import { randomBytes } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { APP_INITIAL_SHA } from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { nativeAppAuthScript } from "./native-app-auth.js";
import { verifyNativeScript } from "./native-verification.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { SourceControlFixture } from "./providers/source-control.js";

const config = cloudTestConfig();
const dashboard = getEnvironmentConfig("development").dashboardUrl;

describe("hosted container verification and human preview lifecycle", () => {
  it("authenticates a native App session and retains protected Working notes", async () => {
    const privateValues: string[] = [];
    await CloudAcceptanceWorld.run(
      config,
      async (world) => {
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
        world.client = await CloudMcpClient.authorize(
          config.platformUrl,
          oauth,
        );
        const identity = oauth.identity();
        privateValues.push(
          identity.password,
          identity.sessionCookie,
          identity.accessToken,
        );
        const created = await createDashboardProject(
          config.platformUrl,
          identity.sessionCookie,
          { name: `Native App ${world.runId}`, template: "app" },
        );
        world.projectId = parseProjectId(created.id);
        await world.client.callTool("workspace.ensure", {
          project_id: created.id,
          start_development_process: true,
        });
        const user = {
          email: `${world.runId}@fixture.invalid`,
          password: randomBytes(24).toString("base64url"),
        };
        privateValues.push(user.password);
        await verifyNativeScript(
          world.client,
          created.id,
          nativeAppAuthScript(user, `Native Working ${world.runId}`),
        );
      },
      undefined,
      { customSecrets: privateValues },
    );
  });
  it("starts only on a human click, shares Working App/D1 with native authentication, retains HMR and refuses inactive startup", async () => {
    const privateValues: string[] = [];
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    const control = new SourceControlFixture(
      release,
      config.cloudflare.platformServiceName,
    );
    try {
      await release.preflight();
      await CloudAcceptanceWorld.run(
        config,
        async (world) => {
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
          world.client = await CloudMcpClient.authorize(
            config.platformUrl,
            oauth,
          );
          const client = world.client;
          const identity = oauth.identity();
          privateValues.push(
            identity.password,
            identity.sessionCookie,
            identity.accessToken,
          );
          const created = await createDashboardProject(
            config.platformUrl,
            identity.sessionCookie,
            {
              name: `Container verification ${world.runId}`,
              template: "app",
            },
          );
          const projectId = created.id;
          world.projectId = parseProjectId(projectId);
          await release.recordProjects([world.projectId]);
          await control.create(world.projectId, runId, world.cloudflare);
          const selection = { project_id: projectId };
          const call = (name: string, input: Record<string, unknown> = {}) =>
            client.callTool(name, { ...selection, ...input });
          const prepared = await call("workspace.ensure");
          expect(prepared).toMatchObject({
            workspace: { status: "ready" },
            development_process: { status: "not_running" },
            preview_start: { status: "available", reason: "none" },
            preview: {
              status: "unavailable",
              reason: "development_process_not_running",
            },
          });
          const git = await call("workspace.exec", {
            argv: ["git", "rev-parse", "HEAD"],
          });
          expect(git).toMatchObject({
            execution_outcome: "completed",
            exit_code: 0,
          });
          expect(String(git.stdout).trim()).toBe(APP_INITIAL_SHA);
          expect(
            await world.postgres.developmentCheckpointCount(world.projectId),
          ).toBe(0);

          const page = await world.browser.newPage();
          await page.goto(dashboard);
          await page.getByLabel("Email", { exact: true }).fill(identity.email);
          await page
            .getByLabel("Password", { exact: true })
            .fill(identity.password);
          const login = page.waitForResponse(
            (r) => new URL(r.url()).pathname === "/api/sign-in",
          );
          await page
            .getByRole("button", { name: "Login", exact: true })
            .click();
          expect((await login).status()).toBe(204);
          await browserExpect(
            page.getByRole("heading", { name: "Projects", exact: true }),
          ).toBeVisible();
          let starts = 0,
            navigation = 0,
            ensures = 0;
          page.on("request", (r) => {
            const path = new URL(r.url()).pathname;
            if (path === `/api/projects/${projectId}/workspace/preview-start`)
              starts++;
            if (path === `/api/projects/${projectId}/workspace/preview-url`)
              navigation++;
            if (path.endsWith("/workspace/ensure")) ensures++;
          });
          await page
            .getByRole("link", { name: created.name, exact: true })
            .click();
          const button = page.getByRole("button", {
            name: "Start preview",
            exact: true,
          });
          const iframe = page.locator('iframe[title="Working app"]');
          await browserExpect(button).toBeEnabled();
          await browserExpect(
            page.getByText("Available", { exact: true }),
          ).toBeVisible();
          await page
            .getByRole("button", {
              name: "Refresh working app status",
              exact: true,
            })
            .click();
          await browserExpect(button).toBeEnabled();
          expect({ starts, navigation, ensures }).toEqual({
            starts: 0,
            navigation: 0,
            ensures: 0,
          });
          await browserExpect(iframe).toHaveCount(0);
          expect(await call("workspace.processes")).toEqual({ processes: [] });

          const starting = page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname ===
              `/api/projects/${projectId}/workspace/preview-start`,
          );
          await button.click();
          const response = await starting;
          expect(response.status()).toBe(200);
          expect(response.headers()["cache-control"]).toBe("no-store");
          await browserExpect(iframe).toHaveAttribute(
            "sandbox",
            "allow-scripts allow-same-origin allow-forms",
          );
          await browserExpect(iframe).toHaveAttribute(
            "referrerpolicy",
            "no-referrer",
          );
          const app = page.frameLocator('iframe[title="Working app"]');
          await browserExpect(
            app.getByRole("heading", { name: "Sign in", exact: true }),
          ).toBeVisible({ timeout: 60_000 });
          const processes = await call("workspace.processes");
          expect((processes.processes as unknown[]).length).toBe(1);

          // Disposable App credentials only: no dashboard/OAuth/preview credentials in native argv.
          // Ordinary local signup and independent preview sign-in prove one actual Working D1/key.
          const user = {
            email: `${world.runId}@fixture.invalid`,
            password: randomBytes(24).toString("base64url"),
          };
          privateValues.push(user.password);
          const note = `Native Working ${world.runId}`;
          const script = nativeAppAuthScript(user, note);
          await verifyNativeScript(client, projectId, script);
          expect(await call("workspace.processes")).toEqual(processes);
          await app.getByLabel("Email", { exact: true }).fill(user.email);
          await app.getByLabel("Password", { exact: true }).fill(user.password);
          await app
            .getByRole("button", { name: "Sign in", exact: true })
            .click();
          await browserExpect(
            app.getByText(note, { exact: true }),
          ).toBeVisible();
          const handle = await iframe.elementHandle();
          const frame = await handle?.contentFrame();
          if (!frame) throw new Error("PRODUCT: private Working frame missing");
          const origin = new URL(frame.url()).origin;
          const cookies = await page.context().cookies(origin);
          expect(
            cookies.some(
              (c) =>
                c.name === "__Secure-vibeeasy-app.session_token" &&
                c.secure &&
                c.httpOnly &&
                c.domain === new URL(origin).hostname,
            ),
          ).toBe(true);
          expect(cookies.some((c) => c.name.includes("better-auth"))).toBe(
            false,
          );
          await frame.evaluate(() => {
            (
              globalThis as typeof globalThis & { task434Document?: boolean }
            ).task434Document = true;
          });
          await call("workspace.edit", {
            path: "src/client/features/notes/notes.tsx",
            old_text: ">Notes</h2>",
            new_text: ">Native verified Notes</h2>",
          });
          await browserExpect(
            app.getByRole("heading", {
              name: "Native verified Notes",
              exact: true,
            }),
          ).toBeVisible({ timeout: 60_000 });
          await page
            .getByRole("button", {
              name: "Refresh working app status",
              exact: true,
            })
            .click();
          expect(
            await frame.evaluate(
              () =>
                (
                  globalThis as typeof globalThis & {
                    task434Document?: boolean;
                  }
                ).task434Document,
            ),
          ).toBe(true);
          expect(
            await iframe.evaluate(
              (node, previous) => node === previous,
              handle,
            ),
          ).toBe(true);
          expect({ starts, navigation, ensures }).toEqual({
            starts: 1,
            navigation: 0,
            ensures: 0,
          });

          // Re-enter after explicit agent startup: the human still clicks and reuses the role.
          await page.reload();
          await browserExpect(button).toBeEnabled();
          await browserExpect(iframe).toHaveCount(0);
          await call("workspace.ensure", { start_development_process: true });
          expect(await call("workspace.processes")).toEqual(processes);
          const reused = page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname ===
              `/api/projects/${projectId}/workspace/preview-start`,
          );
          await button.click();
          expect((await reused).status()).toBe(200);
          await browserExpect(
            app.getByText(note, { exact: true }),
          ).toBeVisible();
          expect(await call("workspace.processes")).toEqual(processes);

          // One owned inactive-before-click case; no injected outage or destructive repetition.
          await page.reload();
          await browserExpect(button).toBeEnabled();
          const active = await world.cloudflare.sourceControl("inspect");
          expect(active.compute.status).toBe("available");
          expect(active.generation).toMatch(/^[a-f0-9-]{36}$/);
          await world.cloudflare.destroyPhysicalState(world.projectId);
          const inactive = await world.cloudflare.sourceControl("inspect");
          expect(inactive.compute.status).toBe("cold");
          expect(inactive.generation).toBeNull();
          expect(inactive.destruction).toMatchObject({
            purpose: "owned_test_reset",
          });
          const before = await world.cloudflare.inspectDiagnostics(
            world.projectId,
          );
          expect(before.error).toBeUndefined();
          const stale = await page.request.post(
            `${dashboard}/api/projects/${projectId}/workspace/preview-start`,
            {
              headers: { Origin: dashboard, "Sec-Fetch-Site": "same-origin" },
              data: {},
            },
          );
          expect(stale.status()).toBe(503);
          expect(stale.headers()["cache-control"]).toBe("no-store");
          await page
            .getByRole("button", {
              name: "Refresh working app status",
              exact: true,
            })
            .click();
          await browserExpect(button).toHaveCount(0);
          await browserExpect(iframe).toHaveCount(0);
          const staleHttp = await page.request.get(origin);
          expect(staleHttp.status()).toBe(503);
          expect(await call("workspace.status")).toMatchObject({
            workspace: { status: "cold" },
            preview_start: { status: "unavailable" },
          });
          const after = await world.cloudflare.inspectDiagnostics(
            world.projectId,
          );
          expect(after.error).toBeUndefined();
          expect(after.matchedInstance?.durableObjectId).toBe(
            before.matchedInstance?.durableObjectId,
          );
          expect(
            after.instances?.some((instance) => instance.state === "running"),
          ).toBe(false);
          expect(await world.cloudflare.sourceControl("inspect")).toEqual(
            inactive,
          );
          expect(
            await world.postgres.developmentCheckpointCount(world.projectId),
          ).toBe(0);
          expect(await call("production.inspect")).toMatchObject({
            current: null,
            desired: null,
          });
        },
        runId,
        { customSecrets: privateValues },
      );
    } finally {
      try {
        await control.close();
        await release.discardReceipt();
      } finally {
        await release.close();
      }
    }
  });
});
