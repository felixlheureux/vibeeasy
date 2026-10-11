import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import {
  ProblemDetailsSchema,
  parseId,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { CloudflareFixture } from "./providers/cloudflare.js";

const config = cloudTestConfig();

describe("real-cloud layered workspace readiness", () => {
  it("observes cold, reachable and rejected application preview without confusing runtime health", async () => {
    await new CloudflareFixture(config.cloudflare).verifyNativeTarget();
    const runId = createRunId();
    await CloudAcceptanceWorld.run(
      config,
      async (world) => {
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
        world.client = await CloudMcpClient.authorize(
          config.platformUrl,
          oauth,
        );
        const client = world.client;
        const created = await createDashboardProject(
          config.platformUrl,
          oauth.identity().sessionCookie,
          {
            template: "basic",
            name: `Readiness ${runId}`,
          },
        );
        const projectId = String(created.id);
        world.projectId = parseId("project", projectId);
        const selection = { project_id: projectId };
        expect(
          WorkspaceStateSchema.parse(
            await client.callTool("workspace.status", selection),
          ),
        ).toEqual({
          workspace: { status: "cold" },
          development_process: { status: "not_running" },
          preview: { status: "unavailable", reason: "workspace_not_ready" },
        });
        // A fixture application rejects HEAD on demand while GET/dev process
        // remain healthy. No platform routing or provider fault is manufactured.
        const configRead = await client.callTool("workspace.read", {
          ...selection,
          path: "vite.config.ts",
        });
        const original = String(configRead.content);
        expect(original).toContain("  plugins: [");
        const source =
          'import { existsSync } from "node:fs";\n' +
          original.replace(
            "  plugins: [",
            `  plugins: [
    { name: "readiness-fixture", configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method === "HEAD" && existsSync(".preview-reject")) {
          response.statusCode = 503; response.end(); return;
        }
        next();
      });
    } },`,
          );
        await client.callTool("workspace.write", {
          ...selection,
          path: "vite.config.ts",
          content: source,
        });
        const ensured = await client.callToolResult(
          "workspace.ensure",
          selection,
        );
        expect(
          /preview_url|https?:\/\/[^\s"\\]+\.preview\.vibeeasy\.dev/.test(
            JSON.stringify(ensured),
          ),
        ).toBe(false);
        expect(ensured.structuredContent).toMatchObject({
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        });
        const observe = async () =>
          WorkspaceStateSchema.parse(
            await client.callTool("workspace.status", selection),
          );
        expect(await observe()).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        });
        // A reachable preview does not establish a recorded Browser Run session.
        // Verify the coordinated error-catalog cutover without acquiring one.
        await expect(
          client.callToolResult("browser.inspect", selection),
        ).rejects.toThrow(
          /MCP tool browser.inspect reported an error:.*browser\.session_not_found/,
        );
        const missingSession = await fetch(
          new URL(
            `/v1/projects/${projectId}/browser/inspect`,
            config.platformUrl,
          ),
          { headers: { Cookie: oauth.identity().sessionCookie } },
        );
        expect(missingSession.status).toBe(409);
        const missingSessionError = ProblemDetailsSchema.parse(
          await missingSession.json(),
        );
        expect(missingSessionError.code).toBe("browser.session_not_found");
        expect(missingSessionError.retry).toBe("after_user_action");
        expect(missingSessionError.detail.includes("browser.open")).toBe(true);
        expect(await observe()).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        });
        await client.callTool("workspace.write", {
          ...selection,
          path: ".preview-reject",
          content: "reject HEAD",
        });
        expect(await observe()).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "unavailable", reason: "application_unavailable" },
        });
        await expect(
          client.callToolResult("browser.open", selection),
        ).rejects.toThrow(
          /MCP tool browser.open reported an error:.*preview\.unavailable/,
        );
        const removed = await client.callTool("workspace.exec", {
          ...selection,
          argv: ["rm", ".preview-reject"],
        });
        expect(removed).toMatchObject({
          execution_outcome: "completed",
          exit_code: 0,
          timed_out: false,
        });
        const restored = await observe();
        expect(restored).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
          preview: { status: "available", reason: "none" },
        });

        // HEAD readiness and rendered Browser Run evidence are separate claims.
        // No checkpoint or deployment occurs anywhere in this disposable journey.
        let boundary = "browser.open";
        try {
          const opened = await client.callTool("browser.open", selection);
          expect(opened).toEqual({ status: "open" });
          boundary = "browser.inspect";
          const inspected = await client.callTool("browser.inspect", selection);
          expect(Object.hasOwn(inspected, "url")).toBe(false);
          // Basic's React-rendered heading is absent from its initial HTML shell.
          // This proves JavaScript rendered, rather than just an HTTP 200.
          expect(JSON.stringify(inspected)).toContain("Temperature studio");
          boundary = "browser.screenshot";
          const shot = await client.callToolResult("browser.screenshot", {
            ...selection,
            width: 640,
            height: 480,
          });
          expect(shot.structuredContent).toEqual({
            mime_type: "image/jpeg",
            width: 640,
            height: 480,
          });
          const images = shot.content.filter((item) => item.type === "image");
          expect(images).toHaveLength(1);
          expect(images[0]).toMatchObject({ mimeType: "image/jpeg" });
          const bytes = Buffer.from(
            (images[0] as { data: string }).data,
            "base64",
          );
          expect(bytes.byteLength).toBeGreaterThan(0);
          expect(bytes.byteLength).toBeLessThanOrEqual(
            DEFAULT_QUOTA_POLICY.observation.maxBrowserScreenshotBytes,
          );
          expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
        } catch (error) {
          // Read-only observation after failure; never replay an unknown open.
          // Retain only canonical readiness, not browser content or capabilities.
          const after = await observe().catch(() => undefined);
          throw new Error(
            `PRODUCT: ready-preview first failing boundary=${boundary}; before=${JSON.stringify(restored)}; after=${JSON.stringify(after ?? "observation_failed")}`,
            { cause: error },
          );
        }
        await client.callTool("browser.close", selection);
      },
      runId,
    );
  });
});
