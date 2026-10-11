import { parseId, WorkspaceStateSchema } from "@vibeeasy/contracts";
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
        expect(await observe()).toMatchObject({
          preview: { status: "available", reason: "none" },
        });
      },
      runId,
    );
  });
});
