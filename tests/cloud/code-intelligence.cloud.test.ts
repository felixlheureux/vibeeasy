import { describe, expect, it } from "vitest";
import { DEFAULT_QUOTA_POLICY } from "../../packages/config/src/index.js";
import {
  CodeDiagnosticsResultSchema,
  CodeLocationsResultSchema,
  CodeOutlineResultSchema,
  MAX_CODE_DIAGNOSTICS,
  MAX_CODE_LOCATIONS,
  MAX_OUTLINE_SYMBOLS,
  parseId,
} from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const config = cloudTestConfig();
const runId = createRunId();
const policy = DEFAULT_QUOTA_POLICY.observation;

function assertPublicPaths(value: unknown): void {
  const serialized = JSON.stringify(value);
  expect(serialized).not.toMatch(
    /\/workspace\/|file:\/\/|\/home\/|\/tmp\/|container_id|sandbox_id|provider_id/i,
  );
}

describe("real-cloud code intelligence", () => {
  it("synchronizes cross-file edits and bounds semantic results through MCP", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
      );
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const identity = oauth.identity();
      world.userEmail = identity.email;
      const workspace = await world.postgres.createPersonalWorkspace(
        identity.email,
        runId,
      );
      world.workspaceId = workspace.internalId;
      const client = world.client;
      expect((await client.listTools()).map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          "code.outline",
          "code.definition",
          "code.references",
          "code.diagnostics",
        ]),
      );

      const created = await client.callTool("projects.create", {
        workspace_id: workspace.publicId,
        name: `Code intelligence ${runId}`,
        idempotency_key: crypto.randomUUID(),
      });
      const projectId = String(created.id);
      world.projectId = parseId("project", projectId);
      world.github = await GitHubRepositoryFixture.connect(
        config.github,
        `project-${world.projectId}`,
      );
      await world.github.branchSha();
      await client.callTool("workspace.ensure", { project_id: projectId });

      const write = (path: string, content: string) =>
        client.callTool("workspace.write", {
          project_id: projectId,
          path,
          content,
        });
      const source = "export const sharedValue = 1;\n";
      const consumer =
        'import { sharedValue } from "./semantic-source";\nexport const computed = sharedValue;\n';
      const position = {
        project_id: projectId,
        path: "src/semantic-consumer.ts",
        line: 2,
        character:
          "export const computed = sharedValue;".indexOf("sharedValue") + 1,
      };
      await write("src/semantic-source.ts", source);
      await write("src/semantic-consumer.ts", consumer);

      const outline = CodeOutlineResultSchema.parse(
        await client.callTool("code.outline", {
          project_id: projectId,
          path: "src/semantic-source.ts",
        }),
      );
      expect(
        outline.symbols.some((symbol) => symbol.name === "sharedValue"),
      ).toBe(true);
      const beforeDefinition = CodeLocationsResultSchema.parse(
        await client.callTool("code.definition", position),
      );
      expect(beforeDefinition.locations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "src/semantic-source.ts",
            range: expect.objectContaining({
              start: expect.objectContaining({ line: 1 }),
            }),
          }),
        ]),
      );
      const beforeReferences = CodeLocationsResultSchema.parse(
        await client.callTool("code.references", position),
      );
      expect(beforeReferences.locations.length).toBeGreaterThanOrEqual(2);

      await client.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/semantic-source.ts",
        old_text: source,
        new_text:
          "export const pad = 0;\nexport const sharedValue = 1;\nexport const derived = sharedValue;\n",
      });
      const afterDefinition = CodeLocationsResultSchema.parse(
        await client.callTool("code.definition", position),
      );
      expect(afterDefinition.locations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "src/semantic-source.ts",
            range: expect.objectContaining({
              start: expect.objectContaining({ line: 2 }),
            }),
          }),
        ]),
      );
      const afterReferences = CodeLocationsResultSchema.parse(
        await client.callTool("code.references", position),
      );
      expect(afterReferences.locations.length).toBeGreaterThan(
        beforeReferences.locations.length,
      );
      expect(afterReferences.locations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "src/semantic-source.ts",
            range: expect.objectContaining({
              start: expect.objectContaining({ line: 3 }),
            }),
          }),
        ]),
      );

      await write(
        "src/semantic-outline.ts",
        Array.from(
          { length: MAX_OUTLINE_SYMBOLS + 5 },
          (_, index) => `export const outline${index} = ${index};`,
        ).join("\n"),
      );
      const largeOutline = CodeOutlineResultSchema.parse(
        await client.callTool("code.outline", {
          project_id: projectId,
          path: "src/semantic-outline.ts",
        }),
      );
      expect(largeOutline.symbols.length).toBeLessThanOrEqual(
        MAX_OUTLINE_SYMBOLS,
      );
      expect(largeOutline.truncated).toBe(true);

      await write(
        "src/semantic-references.ts",
        `import { sharedValue } from "./semantic-source";\nexport const many = [\n${Array.from({ length: policy.maxCodeReferences + 5 }, () => "  sharedValue,").join("\n")}\n];\n`,
      );
      const largeReferences = CodeLocationsResultSchema.parse(
        await client.callTool("code.references", position),
      );
      expect(largeReferences.locations.length).toBeLessThanOrEqual(
        Math.min(MAX_CODE_LOCATIONS, policy.maxCodeReferences),
      );
      expect(largeReferences.truncated).toBe(true);

      await write(
        "src/semantic-diagnostics.ts",
        Array.from(
          { length: policy.maxCodeDiagnostics + 5 },
          (_, index) =>
            `export const diagnostic${index} = missingDiagnostic${index};`,
        ).join("\n"),
      );
      const diagnostics = CodeDiagnosticsResultSchema.parse(
        await client.callTool("code.diagnostics", {
          project_id: projectId,
          scope: "workspace",
        }),
      );
      expect(diagnostics.diagnostics.length).toBeLessThanOrEqual(
        Math.min(MAX_CODE_DIAGNOSTICS, policy.maxCodeDiagnostics),
      );
      expect(diagnostics.truncated).toBe(true);
      expect(
        diagnostics.diagnostics.some(
          (item) => item.path === "src/semantic-diagnostics.ts",
        ),
      ).toBe(true);

      for (const result of [
        outline,
        beforeDefinition,
        beforeReferences,
        afterDefinition,
        afterReferences,
        largeOutline,
        largeReferences,
        diagnostics,
      ]) {
        assertPublicPaths(result);
      }
    });
  });
});
