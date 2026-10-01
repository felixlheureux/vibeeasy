import { randomUUID } from "node:crypto";
import { expect as browserExpect } from "@playwright/test";
import {
  dashboardDevelopmentProfile,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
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
      await world.postgres.admitEmail(email);
      world.userEmail = email;
      const signup = await fetch(
        new URL("/api/auth/sign-up/email", config.authUrl),
        {
          method: "POST",
          headers: {
            Origin: config.authUrl,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "Dashboard acceptance",
            email,
            password,
          }),
        },
      );
      expect(signup.status).toBe(200);

      const page = await world.browser.newPage();
      await page.goto(dashboardUrl);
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
      const signInResponse = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/api/sign-in",
      );
      await page.getByRole("button", { name: "Login" }).click();
      const signInStatus = (await signInResponse).status();
      const immediateIdentity = await page.request.get(
        new URL("/api/identity", dashboardUrl).toString(),
      );
      if (signInStatus !== 303 || immediateIdentity.status() !== 200) {
        throw new Error(
          `Dashboard sign-in did not establish a Platform session: sign-in=${signInStatus}, identity=${immediateIdentity.status()}, path=${new URL(page.url()).pathname}, origin=${signInOrigin}, site=${signInSite}`,
        );
      }
      await browserExpect(
        page.getByRole("heading", { name: "You’re signed in" }),
      ).toBeVisible();

      const identity = await page.request.get(
        new URL("/api/identity", dashboardUrl).toString(),
      );
      expect(identity.status()).toBe(200);
      expect(await identity.json()).toEqual({ authenticated: true });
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
      await page.getByRole("button", { name: "Sign out" }).click();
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
      await page.close();
    });
  });
});
