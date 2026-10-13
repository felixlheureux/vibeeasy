import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { prepareBasicTestApplication } from "./basic-test-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import { captureRoleIdentityDiagnostic } from "./role-diagnostics.js";

const config = cloudTestConfig();
const runId = createRunId();

function stringField(value: Record<string, unknown>, field: string): string {
  const result = value[field];
  if (typeof result !== "string") {
    throw new Error(`PRODUCT: expected ${field} in structured MCP result`);
  }
  return result;
}

function assertDedicatedDevelopmentPreview(url: string): URL {
  const parsed = new URL(url);
  expect(parsed.protocol).toBe("https:");
  expect(parsed.hostname).toMatch(
    /^prj-[0-9a-hjkmnp-tv-z]{26}\.preview\.vibeeasy\.dev$/,
  );
  expect(parsed.hostname.split(".")).toHaveLength(4);
  expect(parsed.hostname).not.toContain("sandbox-dev");
  expect(parsed.hostname).not.toContain("workers.dev");
  expect(/^\/s\/[^/]+/.test(parsed.pathname)).toBe(true);
  return parsed;
}

describe("real-cloud preview HTTP and HMR acceptance (Task 70)", () => {
  it("proves bootstrapped preview origin serves HTTP/SPA/assets and preserves live Vite HMR without reload or cross-project leakage", async () => {
    await new CloudflareFixture(config.cloudflare).verifyNativeTarget();
    await CloudAcceptanceWorld.run(config, async (world) => {
      // 1. Authorize MCP and create personal workspace
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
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
      const workspace = await world.postgres.personalWorkspace(identity.email);
      world.workspaceId = workspace.internalId;
      const client = world.client;

      // 2. Create Project A
      const createdA = await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        {
          // Supported Basic; the explicit observation/recovery application is authored below.
          template: "basic",
          name: `Preview HMR Test A ${runId}`,
        },
      );
      const projectIdA = stringField(createdA, "id");
      world.projectId = parseId("project", projectIdA);
      await prepareBasicTestApplication(client, projectIdA);

      // 3. Ensure Project A workspace runtime
      const ensuredA = await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectIdA,
      });
      expect(Object.hasOwn(ensuredA ?? {}, "preview_url")).toBe(false);
      expect(ensuredA).toMatchObject({
        workspace: { status: "ready" },
      });
      const previewUrlA = await world.dashboardPreview.url(
        oauth.identity(),
        projectIdA,
      );
      const previewOriginA =
        assertDedicatedDevelopmentPreview(previewUrlA).origin;
      const bootstrapA = await fetch(previewUrlA, { redirect: "manual" });
      expect(bootstrapA.status).toBe(302);
      expect(bootstrapA.headers.get("location")).toBe("/");
      expect(
        /^__Host-ve_preview=/.test(bootstrapA.headers.get("set-cookie") ?? ""),
      ).toBe(true);
      expect(
        /;\s*Domain=/i.test(bootstrapA.headers.get("set-cookie") ?? ""),
      ).toBe(false);

      // =======================================================================
      // Milestone 1 — HTTP/SPA/assets acceptance
      // =======================================================================
      const initialMarker = "VIBEEASY_E2E_INITIAL";
      const browser = world.browser;
      const pageA = await browser
        .open(previewUrlA, initialMarker)
        .catch(async (cause) => {
          await captureRoleIdentityDiagnostic(
            client,
            parseId("project", projectIdA),
          );
          throw cause;
        });

      // Verify canonical URL/origin after redirects
      const pageOrigin = new URL(pageA.url()).origin;
      expect(pageOrigin).toBe(previewOriginA);

      // Verify /@vite/client returns valid Vite client script
      const viteClientUrl = new URL("/@vite/client", pageA.url()).toString();
      const viteClientRes = await pageA.request.get(viteClientUrl);
      expect(viteClientRes.status()).toBe(200);
      const viteClientText = await viteClientRes.text();
      expect(viteClientText).toContain("createHotContext");

      // Verify application assets resolve (e.g. /src/client/main.tsx)
      const assetUrl = new URL("/src/client/main.tsx", pageA.url()).toString();
      const assetRes = await pageA.request.get(assetUrl);
      expect(assetRes.status()).toBe(200);

      // Verify query string is preserved without dropping search parameters
      const queryTestUrl = new URL(
        "/?query_probe=probe_val",
        pageA.url(),
      ).toString();
      const queryRes = await pageA.request.get(queryTestUrl);
      expect(queryRes.status()).toBe(200);

      // Verify non-idempotent POST request through proxy
      // POST requests must not hang, and are not replayed on upstream status
      const postUrl = new URL(
        "/non-existent-api-endpoint",
        pageA.url(),
      ).toString();
      const postRes = await pageA.request.post(postUrl, {
        data: JSON.stringify({ ping: "pong" }),
        headers: { "Content-Type": "application/json" },
      });
      // Vite dev server returns 404 or 405 for unhandled POST endpoints; proxy passes it cleanly
      expect([200, 404, 405]).toContain(postRes.status());

      // =======================================================================
      // Milestone 2 — Persistent-page HMR acceptance
      // =======================================================================
      // Track navigation events to prove HMR does NOT trigger a full page reload
      let fullNavigations = 0;
      pageA.on("framenavigated", (frame) => {
        if (frame === pageA.mainFrame()) {
          fullNavigations++;
        }
      });

      // Track WebSocket connections to prove HMR uses a genuine WebSocket upgrade
      const webSockets: {
        url: string;
        open: boolean;
        updates: number;
        error: boolean;
      }[] = [];
      pageA.on("websocket", (ws) => {
        const entry = { url: ws.url(), open: true, updates: 0, error: false };
        webSockets.push(entry);
        ws.on("close", () => {
          entry.open = false;
        });
        ws.on("socketerror", () => {
          entry.error = true;
        });
        ws.on("framereceived", ({ payload }) => {
          if (typeof payload !== "string" || payload.length > 65_536) return;
          try {
            if ((JSON.parse(payload) as { type?: unknown }).type === "update") {
              entry.updates++;
            }
          } catch {
            // Non-JSON application frames are untrusted and irrelevant to Vite HMR.
          }
        });
      });

      // Register the observer before a deliberate reload so the initial Vite
      // connection is visible. Count only navigations after this setup reload.
      await pageA.reload({ waitUntil: "networkidle" });
      await expect
        .poll(() => webSockets.length, { timeout: 15_000 })
        .toBeGreaterThan(0);
      const expectedSocketOrigin = pageOrigin.replace(/^http/, "ws");
      const hmrSockets = webSockets.filter((ws) => {
        const url = new URL(ws.url);
        return url.origin === expectedSocketOrigin;
      });
      expect(hmrSockets).toHaveLength(1);
      expect(
        webSockets.map((ws) => ({
          origin: new URL(ws.url).origin,
          open: ws.open,
          error: ws.error,
        })),
      ).toEqual([{ origin: expectedSocketOrigin, open: true, error: false }]);
      expect(hmrSockets[0]?.open).toBe(true);
      fullNavigations = 0;

      // Cross the former quiet/max-age triggers and a real retirement deadline
      // without HTTP activity postponing it. The open HMR socket must veto
      // checkpoint quiescence itself, not merely physical destruction.
      const observedAt = Date.now();
      const observationWindow =
        DEFAULT_RUNTIME_CONFIG.maintenance.idleRetirementDelayMs +
        DEFAULT_RUNTIME_CONFIG.maintenance.alarmRetryDelayMs;
      let uninterrupted = true;
      let checkpointCount = 0;
      await expect
        .poll(
          async () => {
            checkpointCount = await world.postgres.developmentCheckpointCount(
              parseId("project", projectIdA),
            );
            uninterrupted &&=
              hmrSockets[0]?.open === true &&
              hmrSockets[0]?.error === false &&
              fullNavigations === 0;
            return (
              !uninterrupted ||
              checkpointCount > 0 ||
              Date.now() - observedAt >= observationWindow
            );
          },
          { timeout: observationWindow + 10_000, interval: 1000 },
        )
        .toBe(true);
      expect(uninterrupted).toBe(true);
      expect(checkpointCount).toBe(0);
      for (const path of ["/", "/@vite/client", "/src/client/main.tsx"]) {
        expect(
          (
            await pageA.request.get(new URL(path, pageA.url()).toString())
          ).status(),
        ).toBe(200);
      }
      // Interactive admission must remain usable after the observation window.
      expect(
        await client.callTool("workspace.exec", {
          project_id: projectIdA,
          argv: ["true"],
        }),
      ).toMatchObject({
        exit_code: 0,
        execution_outcome: "completed",
        timed_out: false,
        truncated: false,
      });

      // Place an in-memory JS sentinel that a full navigation/reload would destroy
      const sentinelValue = `sentinel_${crypto.randomUUID()}`;
      await pageA.evaluate((val) => {
        (
          window as unknown as { __vibeeasyHmrSentinel?: string }
        ).__vibeeasyHmrSentinel = val;
      }, sentinelValue);

      // Verify initial state before source edit
      expect(
        await pageA.evaluate(
          () =>
            (window as unknown as { __vibeeasyHmrSentinel?: string })
              .__vibeeasyHmrSentinel,
        ),
      ).toBe(sentinelValue);

      // Perform a focused source edit in src/App.tsx
      const initialRead = await client.callTool("workspace.read", {
        project_id: projectIdA,
        path: "src/App.tsx",
      });
      const initialSource = stringField(initialRead, "content");
      const hmrMarker = `VIBEEASY_HMR_${crypto.randomUUID()}`;
      const updatedSource = initialSource.replace(initialMarker, hmrMarker);
      expect(updatedSource).not.toBe(initialSource);

      await client.callTool("workspace.write", {
        project_id: projectIdA,
        path: "src/App.tsx",
        content: updatedSource,
      });
      const updatedRead = await client.callTool("workspace.read", {
        project_id: projectIdA,
        path: "src/App.tsx",
      });
      expect(stringField(updatedRead, "content")).toBe(updatedSource);
      await expect
        .poll(
          async () => {
            const response = await pageA.request.get(
              new URL("/src/App.tsx", pageA.url()).toString(),
            );
            return (
              response.status() === 200 &&
              (await response.text()).includes(hmrMarker)
            );
          },
          { timeout: 30_000 },
        )
        .toBe(true);

      // Wait on the actual rendered DOM condition, not a fixed sleep
      await expect
        .poll(() => pageA.locator("#e2e-marker").textContent(), {
          timeout: 60_000,
        })
        .toBe(hmrMarker);
      expect(hmrSockets[0]?.open).toBe(true);
      expect(hmrSockets[0]?.updates).toBeGreaterThan(0);

      // PROOF 1: In-memory JS sentinel survived the update
      const survivingSentinel = await pageA.evaluate(
        () =>
          (window as unknown as { __vibeeasyHmrSentinel?: string })
            .__vibeeasyHmrSentinel,
      );
      expect(survivingSentinel).toBe(sentinelValue);

      // PROOF 2: Navigation count did not increment (zero full page reloads)
      expect(fullNavigations).toBe(0);

      // PROOF 3: Vite updates traversed the same-origin socket, without a
      // direct connection to localhost, workers.dev, or another Project.

      // =======================================================================
      // Milestone 3 — Cross-project isolation + diagnostics
      // =======================================================================
      // The second Project has its own existing cleanup world; shared identity stays with A.
      await CloudAcceptanceWorld.run(
        config,
        async (second) => {
          const createdB = await createDashboardProject(
            config.platformUrl,
            oauth.identity().sessionCookie,
            {
              // Supported Basic; the explicit observation/recovery application is authored below.
              template: "basic",
              name: `Preview HMR Test B ${runId}`,
            },
          );
          const projectIdB = stringField(createdB, "id");
          const projectInternalIdB = parseId("project", projectIdB);
          second.projectId = projectInternalIdB;
          await prepareBasicTestApplication(client, projectIdB);

          const ensuredB = await client.callTool("workspace.ensure", {
            start_development_process: true,
            project_id: projectIdB,
          });
          expect(Object.hasOwn(ensuredB ?? {}, "preview_url")).toBe(false);
          expect(ensuredB).toMatchObject({
            workspace: { status: "ready" },
          });
          const previewUrlB = await world.dashboardPreview.url(
            oauth.identity(),
            projectIdB,
          );
          const previewOriginB =
            assertDedicatedDevelopmentPreview(previewUrlB).origin;

          // Verify Project A and Project B have distinct preview URLs
          expect(previewUrlA !== previewUrlB).toBe(true);
          expect(previewOriginA).not.toBe(previewOriginB);
          const bootstrapB = await fetch(previewUrlB, { redirect: "manual" });
          expect(bootstrapB.status).toBe(302);
          expect(bootstrapB.headers.get("location")).toBe("/");
          expect(
            /^__Host-ve_preview=/.test(
              bootstrapB.headers.get("set-cookie") ?? "",
            ),
          ).toBe(true);
          expect(
            /;\s*Domain=/i.test(bootstrapB.headers.get("set-cookie") ?? ""),
          ).toBe(false);
          const tokenA = new URL(previewUrlA).pathname.slice(3);
          const crossProject = await fetch(`${previewOriginB}/s/${tokenA}`, {
            redirect: "manual",
          });
          expect(crossProject.status).toBe(404);
          expect(crossProject.headers.get("set-cookie") === null).toBe(true);
          const pageB = await second.browser.open(previewUrlB, initialMarker);
          expect(new URL(pageB.url()).origin).toBe(previewOriginB);
          expect(new URL(pageB.url()).pathname === "/").toBe(true);
          const cookiesB = await pageB.context().cookies(previewOriginB);
          expect(
            cookiesB
              .filter((c) => c.name === "__Host-ve_preview")
              .map(({ domain, httpOnly, secure }) => ({
                domain,
                httpOnly,
                secure,
              }))[0],
          ).toMatchObject({
            domain: new URL(previewOriginB).hostname,
            httpOnly: true,
            secure: true,
          });
          const socketsB: string[] = [];
          pageB.on("websocket", (socket) =>
            socketsB.push(new URL(socket.url()).origin),
          );
          await pageB.reload({ waitUntil: "networkidle" });
          await expect
            .poll(() => socketsB.length, { timeout: 15_000 })
            .toBeGreaterThan(0);
          expect(socketsB).toEqual([previewOriginB.replace(/^http/, "ws")]);
          for (const path of [
            "/@vite/client",
            "/src/client/main.tsx",
            "/dashboard/settings",
          ]) {
            expect(
              (await pageB.request.get(`${previewOriginB}${path}`)).status(),
            ).toBe(200);
          }
          const readB = await client.callTool("workspace.read", {
            project_id: projectIdB,
            path: "src/App.tsx",
          });
          const markerB = `VIBEEASY_HMR_B_${crypto.randomUUID()}`;
          await second.browser.assertHmr(
            pageB,
            client,
            projectIdB,
            stringField(readB, "content").replace(initialMarker, markerB),
            markerB,
          );
          expect(await pageA.locator("#e2e-marker").textContent()).toBe(
            hmrMarker,
          );
        },
        `${runId}-second`,
      );
    });
  });
});
