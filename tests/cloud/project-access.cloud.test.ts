import { request } from "node:https";
import { expect as browserExpect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { parseProjectId } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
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

describe("hosted Project access boundary", () => {
  it("keeps cold observation passive and fences revoked/foreign accounts", async () => {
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
      expect(
        await client.callTool("workspace.status", { project_id: projectId }),
      ).toMatchObject({ workspace: { status: "cold" } });
      // Retired clients must not mint credentials or prepare Project compute.
      for (const operation of ["preview-url", "preview-start"])
        for (const method of ["GET", "POST"])
          for (const [origin, prefix] of [
            [config.platformUrl, "/v1"],
            [dashboard, "/api"],
          ] as const) {
            const response = await fetch(
              `${origin}${prefix}/projects/${projectId}/workspace/${operation}`,
              {
                method,
                headers: {
                  Cookie: identity.sessionCookie,
                  Origin: origin,
                  "Sec-Fetch-Site": "same-origin",
                },
                redirect: "manual",
              },
            );
            expect(response.status).toBe(404);
            expect(response.headers.get("set-cookie")).toBeNull();
            expect(response.headers.get("location")).toBeNull();
            await response.body?.cancel();
          }
      for (const upgrade of [false, true]) {
        const result = await new Promise<{
          status: number | undefined;
          cookie: string[] | undefined;
          location: string | undefined;
        }>((resolve, reject) => {
          // Connect with verified API TLS, but exercise the retired ingress Host.
          const probe = request(
            config.platformUrl,
            {
              headers: {
                Host: `prj-${projectId.slice(4)}.preview.vibeeasy.dev`,
                Cookie: "__Host-ve_preview=retired",
                ...(upgrade
                  ? {
                      Connection: "Upgrade",
                      Upgrade: "websocket",
                      "Sec-WebSocket-Version": "13",
                      "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
                    }
                  : {}),
              },
            },
            (response) => {
              resolve({
                status: response.statusCode,
                cookie: response.headers["set-cookie"],
                location: response.headers.location,
              });
              response.destroy();
            },
          );
          probe.on("upgrade", (response, socket) => {
            socket.destroy();
            reject(
              new Error(`Retired ingress upgraded: ${response.statusCode}`),
            );
          });
          probe.on("error", reject);
          probe.setTimeout(10_000, () =>
            probe.destroy(new Error("Retired ingress probe timed out")),
          );
          probe.end();
        });
        expect([403, 404]).toContain(result.status);
        expect(result.cookie).toBeUndefined();
        expect(result.location).toBeUndefined();
      }
      expect(
        await client.callTool("workspace.status", { project_id: projectId }),
      ).toMatchObject({ workspace: { status: "cold" } });
      const native = await world.cloudflare.inspectDiagnostics(world.projectId);
      expect(native.error).toBeUndefined();
      expect(native.matchedInstance).toBeUndefined();
      const page = await world.browser.newPage();
      await page.goto(dashboard);
      await login(page, identity);
      await page.getByRole("link", { name: created.name, exact: true }).click();
      const iframe = page.locator("iframe");
      await browserExpect(iframe).toHaveCount(0);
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
        new URL(`/v1/projects/${projectId}/workspace`, config.platformUrl),
        {
          method: "GET",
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
          foreign.client.callTool("workspace.read", {
            project_id: projectId,
            path: "README.md",
          }),
        ).rejects.toThrow("project.not_found");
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
