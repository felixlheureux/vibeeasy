import {
  NATIVE_VERIFICATION_EXAMPLE,
  parseId,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { verifyNativeScript } from "./native-verification.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import { CloudflareFixture } from "./providers/cloudflare.js";

const config = cloudTestConfig();

describe("real-cloud layered workspace readiness", () => {
  it("observes cold, reachable and rejected local application HTTP without confusing runtime health", async () => {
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
        if (request.method === "HEAD" && existsSync(".local-head-reject")) {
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
        const ensured = await client.callToolResult("workspace.ensure", {
          ...selection,
          start_development_process: true,
        });
        expect(
          /preview_url|https?:\/\/[^\s"\\]+\.preview\.vibeeasy\.dev/.test(
            JSON.stringify(ensured),
          ),
        ).toBe(false);
        expect(ensured.structuredContent).toMatchObject({
          workspace: { status: "ready" },
          development_process: { status: "running" },
        });
        const observe = async () =>
          WorkspaceStateSchema.parse(
            await client.callTool("workspace.status", selection),
          );
        expect(await observe()).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
        });
        const tools = await client.listTools();
        for (const name of [
          "browser.open",
          "browser.inspect",
          "browser.interact",
          "browser.screenshot",
          "browser.close",
        ]) {
          expect(tools.some((tool) => tool.name === name)).toBe(false);
          await expect(
            client.callToolResult(name, selection),
          ).rejects.toThrow();
        }
        const script = NATIVE_VERIFICATION_EXAMPLE.replace(
          "await p.getByRole('button',{name:'Act',exact:true}).click();\nawait p.getByRole('button',{name:'Clicked',exact:true}).waitFor();",
          "await p.getByRole('heading',{name:'Temperature studio',exact:true}).waitFor();",
        );
        await client.callTool("workspace.write", {
          ...selection,
          path: ".local-head-reject",
          content: "reject HEAD",
        });
        expect(await observe()).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
        });
        // Public status observes the process; actual HTTP health is checked locally.
        const head = await client.callTool("workspace.exec", {
          ...selection,
          argv: [
            "curl",
            "--silent",
            "--output",
            "/dev/null",
            "--write-out",
            "%{http_code}",
            "--head",
            "http://127.0.0.1:5173",
          ],
        });
        expect(head).toMatchObject({
          execution_outcome: "completed",
          exit_code: 0,
          stdout: "503",
        });
        await verifyNativeScript(client, projectId, script);
        const removed = await client.callTool("workspace.exec", {
          ...selection,
          argv: ["rm", ".local-head-reject"],
        });
        expect(removed).toMatchObject({
          execution_outcome: "completed",
          exit_code: 0,
          command_status: "exited",
        });
        const restored = await observe();
        expect(restored).toEqual({
          workspace: { status: "ready" },
          development_process: { status: "running" },
        });

        // React rendering and image transport remain separate from HEAD readiness.
        await verifyNativeScript(client, projectId, script);
      },
      runId,
    );
  });
});
