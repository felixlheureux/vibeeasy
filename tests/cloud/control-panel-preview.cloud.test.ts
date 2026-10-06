import { expect as browserExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  buildPreviewHost,
  ControlPanelIdentitySchema,
  parseProjectId,
} from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";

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
  it("embeds the private working app with enforced framing, isolated cookies and live HMR", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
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
      const created = await world.client.callTool("projects.create", {
        name: `Overview ${world.runId}`,
      });
      const projectId = String(created.id);
      world.projectId = parseProjectId(projectId);
      const page = await world.browser.newPage();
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
      const openPreview = page.getByRole("button", {
        name: "Open working app",
      });
      await browserExpect(openPreview).toBeDisabled();
      let dashboardEnsureRequests = 0;
      page.on("request", (request) => {
        if (
          new URL(request.url()).pathname ===
          `/api/projects/${projectId}/workspace/ensure`
        )
          dashboardEnsureRequests++;
      });
      const ensured = await world.client.callTool("workspace.ensure", {
        project_id: projectId,
      });
      expect(ensured).toMatchObject({ workspace: { status: "ready" } });
      await page
        .getByRole("button", {
          name: "Refresh working app status",
          exact: true,
        })
        .click();
      await browserExpect(openPreview).toBeEnabled();
      const previewResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          `/api/projects/${projectId}/workspace/preview-url`,
      );
      await page.getByRole("button", { name: "Open working app" }).click();
      expect((await previewResponse).status()).toBe(200);
      expect(dashboardEnsureRequests).toBe(0);
      const origin = `https://${buildPreviewHost(projectId, getEnvironmentConfig("development").previewDomain, "prj-")}`;
      const iframe = page.locator('iframe[title="Working app"]');
      await browserExpect(iframe).toHaveAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms",
      );
      await browserExpect(iframe).toHaveAttribute(
        "referrerpolicy",
        "no-referrer",
      );
      await browserExpect(
        page.frameLocator('iframe[title="Working app"]').locator("#e2e-marker"),
      ).toHaveText("VIBEEASY_E2E_INITIAL");
      const preview = page
        .frames()
        .find((frame) => new URL(frame.url()).origin === origin);
      if (!preview) throw new Error("Working frame missing");
      expect(new URL(preview.url()).pathname).toBe("/");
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
          denied.frameLocator("iframe").locator("#e2e-marker"),
        ).toHaveCount(0);
      } finally {
        await denied.close();
      }
      // Edit through the real existing source primitive; retain document identity to prove HMR.
      await preview.evaluate(() => {
        (window as unknown as { task261Document: boolean }).task261Document =
          true;
      });
      await world.client.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/App.tsx",
        old_text: '<p id="e2e-marker">VIBEEASY_E2E_INITIAL</p>',
        new_text:
          '<p id="e2e-marker">VIBEEASY_E2E_EMBEDDED_HMR</p><button onClick={(event) => { event.currentTarget.textContent = "Working interaction confirmed" }}>Try working app</button>',
      });
      await browserExpect(preview.locator("#e2e-marker")).toHaveText(
        "VIBEEASY_E2E_EMBEDDED_HMR",
      );
      await preview.getByRole("button", { name: "Try working app" }).click();
      await browserExpect(
        preview.getByRole("button", { name: "Working interaction confirmed" }),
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
      await page.close();
    });
  });
});
