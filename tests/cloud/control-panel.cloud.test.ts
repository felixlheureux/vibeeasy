import { randomUUID } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { ControlPanelIdentitySchema } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { reviewDashboardAppearance } from "./dashboard-appearance.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";

const config = cloudTestConfig();
const hybridUrl = dashboardDevelopmentProfile("cloud").dashboardUrl;
const selectedDashboard = process.env.VIBEEASY_DASHBOARD_TEST_URL;
if (selectedDashboard && selectedDashboard !== hybridUrl)
  throw new Error(
    "Dashboard cloud smoke accepts only the configured hybrid loopback URL",
  );
const dashboardUrl =
  selectedDashboard ?? getEnvironmentConfig("development").dashboardUrl;

describe("dashboard browser session", () => {
  it("stays host scoped and Platform verified", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
      const email = `${createRunId()}-${randomUUID()}@example.invalid`;
      const password = `cloud-${randomUUID()}-${randomUUID()}`;
      world.userEmail = email;
      await world.postgres.admitEmail(email);

      const page = await world.browser.newPage();
      await page.goto(dashboardUrl);
      let documents = 0;
      page.on("request", (request) => {
        if (
          request.isNavigationRequest() &&
          request.frame() === page.mainFrame()
        )
          documents++;
      });
      await browserExpect(
        page.getByRole("heading", { name: "Welcome back" }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Create your account" }),
      ).toBeVisible();
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      const [signupResponse] = await Promise.all([
        page.waitForResponse(
          (response) => new URL(response.url()).pathname === "/api/sign-up",
        ),
        page
          .getByRole("button", { name: "Create Account", exact: true })
          .click(),
      ]);
      expect(signupResponse.status()).toBe(204);
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      world.workspaceId = (
        await world.postgres.personalWorkspace(email)
      ).internalId;
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Welcome back" }),
      ).toBeVisible();
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      let signInOrigin = "missing";
      let signInSite = "missing";
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/sign-in") {
          signInOrigin = request.headers().origin ?? "missing";
          signInSite = request.headers()["sec-fetch-site"] ?? "missing";
        }
      });
      const [signInResponse] = await Promise.all([
        page.waitForResponse(
          (response) => new URL(response.url()).pathname === "/api/sign-in",
        ),
        page.getByRole("button", { name: "Login", exact: true }).click(),
      ]);
      const signInStatus = signInResponse.status();
      const immediateIdentity = await page.request.get(
        new URL("/api/identity", dashboardUrl).toString(),
      );
      if (signInStatus !== 204 || immediateIdentity.status() !== 200) {
        throw new Error(
          `Dashboard sign-in did not establish a Platform session: sign-in=${signInStatus}, identity=${immediateIdentity.status()}, path=${new URL(page.url()).pathname}, origin=${signInOrigin}, site=${signInSite}`,
        );
      }
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      expect(documents).toBe(0);
      await reviewDashboardAppearance(page);
      // Verify the published beta routes and centered canvas on a wide screen.
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.getByRole("link", { name: "Guide", exact: true }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Guide", exact: true }),
      ).toBeVisible();
      const guide = page.getByRole("navigation", { name: "Guide sections" });
      const guideBox = await guide.boundingBox();
      expect(
        guideBox && Math.abs(guideBox.x + guideBox.width / 2 - 960) <= 1,
      ).toBe(true);
      await page.screenshot({
        path: "/tmp/task269-hosted-guide-1920.png",
        fullPage: true,
      });
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page
        .getByRole("menuitem", { name: "Account", exact: true })
        .click();
      await browserExpect(page.getByText(email, { exact: true })).toBeVisible();
      const accountResponse = await page.request.get(
        new URL("/api/account", dashboardUrl).href,
      );
      expect(accountResponse.status()).toBe(200);
      expect(accountResponse.headers()["cache-control"]).toBe("no-store");
      expect(await accountResponse.json()).toEqual({ email });
      const settings = page.getByRole("navigation", {
        name: "Account settings",
      });
      const settingsBox = await settings.boundingBox();
      expect(
        settingsBox &&
          Math.abs(settingsBox.x + settingsBox.width / 2 - 960) <= 1,
      ).toBe(true);
      await settings
        .getByRole("link", { name: "Security", exact: true })
        .click();
      await browserExpect(
        page.getByRole("heading", { name: "Security", exact: true }),
      ).toBeVisible();
      for (const label of [
        "Current password",
        "New password",
        "Confirm new password",
      ])
        await browserExpect(
          page.getByLabel(label, { exact: true }),
        ).toHaveValue("");
      await browserExpect(
        page.getByRole("button", {
          name: "Sign out other sessions",
          exact: true,
        }),
      ).toBeVisible();
      await browserExpect(
        settings.getByRole("link", { name: "Security", exact: true }),
      ).toHaveCSS("text-decoration-line", "underline");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: "/tmp/task269-hosted-security-1920.png",
        fullPage: true,
      });
      await page.getByRole("link", { name: "Projects", exact: true }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      const appearanceDocuments = documents;
      expect(new URL(page.url()).origin).toBe(new URL(dashboardUrl).origin);

      const identity = await page.request.get(
        new URL("/api/identity", dashboardUrl).toString(),
      );
      expect(identity.status()).toBe(200);
      expect(
        ControlPanelIdentitySchema.parse(await identity.json()).authenticated,
      ).toBe(true);
      const cookies = await page.context().cookies(dashboardUrl);
      expect(
        cookies.some(
          (cookie) =>
            cookie.name.includes("better-auth") &&
            cookie.httpOnly &&
            cookie.secure,
        ),
      ).toBe(true);
      expect(await page.evaluate(() => document.cookie)).not.toContain(
        "better-auth",
      );
      if (new URL(dashboardUrl).hostname === "localhost") {
        const localModeCookies = await page
          .context()
          .cookies("http://127.0.0.1:5173");
        expect(
          localModeCookies.some((cookie) =>
            cookie.name.includes("better-auth"),
          ),
        ).toBe(false);
      }
      const previewCookies = await page
        .context()
        .cookies("https://p-example.vibeeasy.dev");
      expect(
        previewCookies.some((cookie) => cookie.name.includes("better-auth")),
      ).toBe(false);

      const rejected = await page.request.post(
        new URL("/api/sign-out", dashboardUrl).toString(),
        {
          headers: { Origin: "https://p-example.vibeeasy.dev" },
        },
      );
      expect(rejected.status()).toBe(403);
      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await browserExpect(
        page.getByRole("heading", { name: "Welcome back" }),
      ).toBeVisible();
      expect(
        (
          await page.request.get(
            new URL("/api/identity", dashboardUrl).toString(),
          )
        ).status(),
      ).toBe(401);
      expect(documents).toBe(appearanceDocuments);
      await page.close();
    });
  });
});
