import { expect as browserExpect } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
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
const hybrid = dashboardDevelopmentProfile("cloud").dashboardUrl;
const selected = process.env.VIBEEASY_DASHBOARD_TEST_URL;
if (selected && selected !== hybrid)
  throw new Error(
    "Dashboard preview smoke accepts only the configured hybrid URL",
  );
const dashboard = selected ?? getEnvironmentConfig("development").dashboardUrl;

describe("dashboard canonical Project preview", () => {
  it("opens real development preview with a detached opener and host-isolated cookies", async () => {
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
        page.getByRole("heading", { name: "Development", exact: true }),
      ).toBeVisible();
      await browserExpect(
        page.getByText(/No production release yet/),
      ).toBeVisible();
      const openPreview = page.getByRole("button", { name: "Open Preview" });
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
          name: "Refresh development status",
          exact: true,
        })
        .click();
      await browserExpect(openPreview).toBeEnabled();
      const previewResponse = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          `/api/projects/${projectId}/workspace/preview-url`,
      );
      const popup = page.waitForEvent("popup");
      await page.getByRole("button", { name: "Open Preview" }).click();
      const preview = await popup;
      expect((await previewResponse).status()).toBe(200);
      expect(dashboardEnsureRequests).toBe(0);
      const origin = `https://${buildPreviewHost(projectId, getEnvironmentConfig("development").previewDomain, "prj-")}`;
      await preview.waitForURL(
        (url) => url.origin === origin && url.pathname === "/",
        { timeout: 120_000 },
      );
      await browserExpect(preview.locator("#e2e-marker")).toHaveText(
        "VIBEEASY_E2E_INITIAL",
      );
      expect(await preview.evaluate(() => window.opener === null)).toBe(true);
      const cookies = await preview.context().cookies(origin);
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
      await preview.close();
      await page.close();
    });
  });
});
