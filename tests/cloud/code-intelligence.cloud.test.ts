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
import { createDashboardProject } from "./project-creation.js";
import { CloudflareFixture } from "./providers/cloudflare.js";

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
    await new CloudflareFixture(config.cloudflare).verifyNativeTarget();
    await CloudAcceptanceWorld.run(config, async (world) => {
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      const workspace = await world.postgres.personalWorkspace(oauth.email);
      world.workspaceId = workspace.internalId;
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      expect((await client.listTools()).map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          "code.outline",
          "code.definition",
          "code.references",
          "code.diagnostics",
        ]),
      );

      const created = await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        {
          name: `Code intelligence ${runId}`,
        },
      );
      const projectId = String(created.id);
      world.projectId = parseId("project", projectId);

      await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });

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

      const exec = async (argv: string[]): Promise<string> => {
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv,
        });
        expect(result).toMatchObject({
          exit_code: 0,
          command_status: "exited",
          execution_outcome: "completed",
        });
        expect(typeof result.stdout).toBe("string");
        return String(result.stdout).trim();
      };
      // Kill only the inspected synthetic Project's managed application role.
      // Preserve its record so the actual next semantic request owns restart.
      const roleScript = (role: "dev" | "semantic", terminate = false) => `
const fs = require('node:fs');
const root = '/workspace/.vibeeasy-runtime';
const generation = fs.readFileSync(root + '/generation', 'utf8');
const record = JSON.parse(fs.readFileSync(root + '/' + generation + '/${role}/record.json', 'utf8'));
if (record.role !== '${role}' || record.generation !== generation || !Number.isSafeInteger(record.pid) || record.pid <= 1) throw Error('owned role identity mismatch');
const stat = fs.readFileSync('/proc/' + record.pid + '/stat', 'utf8');
if (stat.slice(stat.lastIndexOf(')') + 1).trim().split(/\\s+/)[19] !== record.birth) throw Error('owned role process identity mismatch');
${terminate ? "process.kill(record.pid, 'SIGTERM');" : ""}
console.log(JSON.stringify({token: record.token, generation: record.generation}));`;
      const bootBeforeRoles = await exec([
        "cat",
        "/proc/sys/kernel/random/boot_id",
      ]);
      const firstSemantic = JSON.parse(
        await exec(["node", "-e", roleScript("semantic", true)]),
      );
      const restartedOutline = CodeOutlineResultSchema.parse(
        await client.callTool("code.outline", {
          project_id: projectId,
          path: "src/semantic-source.ts",
        }),
      );
      expect(
        restartedOutline.symbols.some((symbol) => symbol.name === "derived"),
      ).toBe(true);
      const nextSemantic = JSON.parse(
        await exec(["node", "-e", roleScript("semantic")]),
      );
      expect(nextSemantic.token).not.toBe(firstSemantic.token);
      expect(nextSemantic.generation).toBe(firstSemantic.generation);
      const firstDev = JSON.parse(
        await exec(["node", "-e", roleScript("dev", true)]),
      );
      expect(
        await client.callTool("workspace.ensure", {
          start_development_process: true,
          project_id: projectId,
        }),
      ).toMatchObject({ workspace: { status: "ready" } });
      const nextDev = JSON.parse(await exec(["node", "-e", roleScript("dev")]));
      expect(nextDev.token).not.toBe(firstDev.token);
      expect(nextDev.generation).toBe(firstDev.generation);
      expect(await exec(["cat", "/proc/sys/kernel/random/boot_id"])).toBe(
        bootBeforeRoles,
      );

      // Semantic synchronization must leave source reads and real execution usable.
      await write("src/semantic-diagnostics.ts", "export {};\n");
      const repaired = CodeDiagnosticsResultSchema.parse(
        await client.callTool("code.diagnostics", {
          project_id: projectId,
          scope: "workspace",
        }),
      );
      expect(
        repaired.diagnostics.some(
          (item) => item.path === "src/semantic-diagnostics.ts",
        ),
      ).toBe(false);
      const readback = await client.callTool("workspace.read", {
        project_id: projectId,
        path: "src/semantic-source.ts",
      });
      expect(readback.content).toContain("export const derived = sharedValue;");
      for (const argv of [
        ["pnpm", "typecheck"],
        ["pnpm", "build"],
      ]) {
        expect(
          await client.callTool("workspace.exec", {
            project_id: projectId,
            argv,
          }),
        ).toMatchObject({
          exit_code: 0,
          command_status: "exited",
          execution_outcome: "completed",
        });
      }

      expect(
        await client.callTool("workspace.checkpoint", {
          project_id: projectId,
          message: `Semantic idle recovery ${runId}`,
        }),
      ).toEqual({ checkpointed: true });
      const pair = await world.postgres.currentDevelopmentCheckpoint(
        world.projectId,
      );
      const checkpointSha = pair.source.commitSha;
      expect(
        await world.cloudflare.inspectSourceObject(
          world.projectId,
          pair.source.objectKey,
        ),
      ).toEqual({ sizeBytes: pair.source.sizeBytes });
      // Poll provider metadata, never a process/readiness probe that refreshes activity.
      await expect
        .poll(
          async () =>
            (await world.cloudflare.inspectDiagnostics(world.projectId))
              .matchedInstance?.state,
          { timeout: 60_000, interval: 5_000 },
        )
        .toBe("running");
      await expect
        .poll(
          async () =>
            (await world.cloudflare.inspectDiagnostics(world.projectId))
              .matchedInstance?.state,
          { timeout: 6 * 60_000, interval: 15_000 },
        )
        .toMatch(/^(stopped|inactive)$/);
      expect(
        await client.callTool("workspace.status", { project_id: projectId }),
      ).toMatchObject({ workspace: { status: "cold" } });
      expect(
        await client.callTool("workspace.ensure", {
          start_development_process: true,
          project_id: projectId,
        }),
      ).toMatchObject({ workspace: { status: "ready" } });
      expect(await exec(["git", "rev-parse", "HEAD"])).toBe(checkpointSha);
      const afterIdle = CodeOutlineResultSchema.parse(
        await client.callTool("code.outline", {
          project_id: projectId,
          path: "src/semantic-source.ts",
        }),
      );
      expect(
        afterIdle.symbols.some((symbol) => symbol.name === "derived"),
      ).toBe(true);
      expect(await exec(["cat", "src/semantic-source.ts"])).toContain(
        "export const derived = sharedValue;",
      );
      await exec(["pnpm", "typecheck"]);
      console.info(
        "CLOUD_SEMANTIC_ROLE_IDLE_RECOVERY",
        JSON.stringify({
          runId,
          projectId,
          checkpointSha,
          managedRolesRestarted: true,
          samePhysicalGenerationDuringRoleRestart: true,
          providerObservedIdle: true,
        }),
      );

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
