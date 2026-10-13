import { expect as browserExpect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { prepareBasicTestApplication } from "./basic-test-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { type CloudIdentity, CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";

const config = cloudTestConfig();
const dashboard = getEnvironmentConfig("development").dashboardUrl;

async function login(page: Page, identity: CloudIdentity) {
  await page.getByLabel("Email").fill(identity.email);
  await page.getByLabel("Password").fill(identity.password);
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/api/sign-in",
  );
  await page.getByRole("button", { name: "Login", exact: true }).click();
  expect((await response).status()).toBe(204);
  expect((await page.request.get(`${dashboard}/api/identity`)).status()).toBe(
    200,
  );
}

describe("hosted human-only Working boundary", () => {
  it("keeps cold mint non-waking, embeds one private capability, preserves HMR and fences revoked/foreign accounts", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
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
      const created = await createDashboardProject(
        config.platformUrl,
        identity.sessionCookie,
        { name: `Private ${world.runId}`, template: "basic" },
      );
      const projectId = created.id;
      world.projectId = parseProjectId(projectId);
      await expect(
        world.dashboardPreview.url(identity, projectId),
      ).rejects.toThrow("HTTP 503");
      expect(
        await client.callTool("workspace.status", { project_id: projectId }),
      ).toMatchObject({ workspace: { status: "cold" } });
      await prepareBasicTestApplication(client, projectId);
      const ensured = await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });
      expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
      expect(ensured).toMatchObject({
        workspace: { status: "ready" },
        preview: { status: "unknown" },
      });
      expect(
        await client.callTool("production.inspect", { project_id: projectId }),
      ).toMatchObject({ current: null, production_url: null });

      const page = await world.browser.newPage();
      await page.goto(dashboard);
      await login(page, identity);
      let mints = 0;
      let ensures = 0;
      page.on("request", (req) => {
        const path = new URL(req.url()).pathname;
        if (path === `/api/projects/${projectId}/workspace/preview-start`)
          mints++;
        if (path.endsWith("/workspace/ensure")) ensures++;
      });
      const minted = page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname ===
          `/api/projects/${projectId}/workspace/preview-start`,
      );
      await page.getByRole("link", { name: created.name, exact: true }).click();
      await browserExpect(
        page.getByRole("button", { name: "Start preview", exact: true }),
      ).toBeEnabled();
      expect(mints).toBe(0);
      await page
        .getByRole("button", { name: "Start preview", exact: true })
        .click();
      const response = await minted;
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toBe("no-store");
      const iframe = page.locator('iframe[title="Working app"]');
      await browserExpect(iframe).toHaveAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms",
      );
      await browserExpect(iframe).toHaveAttribute(
        "referrerpolicy",
        "no-referrer",
      );
      const app = page.frameLocator('iframe[title="Working app"]');
      await browserExpect(app.locator("#e2e-marker")).toHaveText(
        "VIBEEASY_E2E_INITIAL",
        { timeout: 60_000 },
      );
      const handle = await iframe.elementHandle();
      const frame = await handle?.contentFrame();
      if (!frame) throw new Error("PRODUCT: Working frame absent");
      expect(new URL(frame.url()).pathname === "/").toBe(true);
      const origin = new URL(frame.url()).origin;
      const html = await page.request.get(origin);
      expect(html.headers()["content-security-policy"]).toContain(
        `frame-ancestors ${dashboard}`,
      );
      const cookies = await page.context().cookies(origin);
      expect(
        cookies.some(
          (cookie) =>
            cookie.name === "__Host-ve_preview" &&
            cookie.domain === new URL(origin).hostname &&
            cookie.httpOnly &&
            cookie.secure &&
            cookie.sameSite === "Lax",
        ),
      ).toBe(true);
      expect(
        cookies.some((cookie) => cookie.name.includes("better-auth")),
      ).toBe(false);
      expect(
        await frame.evaluate(() => {
          try {
            void window.parent.document;
            return false;
          } catch {
            return true;
          }
        }),
      ).toBe(true);
      await frame.evaluate(() => {
        (
          globalThis as typeof globalThis & { fixtureDocument?: boolean }
        ).fixtureDocument = true;
      });
      await client.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/App.tsx",
        old_text: "VIBEEASY_E2E_INITIAL",
        new_text: "PRIVATE_HMR_CONFIRMED",
      });
      await browserExpect(app.locator("#e2e-marker")).toHaveText(
        "PRIVATE_HMR_CONFIRMED",
        { timeout: 60_000 },
      );
      expect(
        await frame.evaluate(
          () =>
            (globalThis as typeof globalThis & { fixtureDocument?: boolean })
              .fixtureDocument,
        ),
      ).toBe(true);
      expect(
        await iframe.evaluate((node, previous) => node === previous, handle),
      ).toBe(true);
      expect(mints).toBe(1);
      expect(ensures).toBe(0);
      expect(
        await page
          .getByRole("link", { name: /open full size|share preview/i })
          .count(),
      ).toBe(0);

      const savedCookie = (await page.context().cookies(dashboard))
        .filter((cookie) => cookie.name.endsWith("better-auth.session_token"))
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join("; ");
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Welcome back" }),
      ).toBeVisible();
      await browserExpect(iframe).toHaveCount(0);
      const revoked = await fetch(
        new URL(
          `/v1/projects/${projectId}/workspace/preview-url`,
          config.platformUrl,
        ),
        {
          method: "POST",
          headers: {
            Cookie: savedCookie,
            Origin: config.platformUrl,
            "Sec-Fetch-Site": "same-origin",
          },
          redirect: "manual",
        },
      );
      expect([401, 403]).toContain(revoked.status);
      expect(revoked.headers.get("cache-control")).toBe("no-store");
      await revoked.body?.cancel();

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
        await expect(
          foreign.dashboardPreview.url(other.identity(), projectId),
        ).rejects.toThrow(/HTTP (403|404)/);
        await login(page, other.identity());
        await browserExpect(iframe).toHaveCount(0);
        expect(
          await page
            .getByRole("link", { name: created.name, exact: true })
            .count(),
        ).toBe(0);
        await page
          .getByRole("button", { name: "Account", exact: true })
          .click();
        await page.getByRole("menuitem", { name: "Sign out" }).click();
        await browserExpect(
          page.getByRole("heading", { name: "Welcome back" }),
        ).toBeVisible();
      });
    });
  });
});
