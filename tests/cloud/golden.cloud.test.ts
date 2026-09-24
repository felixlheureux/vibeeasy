import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/protocol/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const expectedTools = [
  "apps.create",
  "workspace.status",
  "workspace.ensure",
  "workspace.read",
  "workspace.write",
  "workspace.list",
  "workspace.exec",
  "workspace.logs",
  "workspace.processes",
  "workspace.checkpoint",
];

const config = cloudTestConfig();
const runId = createRunId();

function stringField(value: Record<string, unknown>, field: string): string {
  const result = value[field];
  if (typeof result !== "string") {
    throw new Error(`PRODUCT: expected ${field} in structured MCP result`);
  }
  return result;
}

function providerFieldNames(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(providerFieldNames);
  if (!value || typeof value !== "object") return [];

  return Object.entries(value).flatMap(([key, nested]) => [
    ...(/(?:^|_)(?:sandbox|container|repository|provider)(?:_|$)|^process_id$/i.test(
      key,
    )
      ? [key]
      : []),
    ...providerFieldNames(nested),
  ]);
}

describe("real-cloud golden development loop", () => {
  it("proves OAuth, MCP, HMR, checkpoint durability, and physical-state recovery", async () => {
    await CloudAcceptanceWorld.run(config, async (world) => {
      const authHealth = await fetch(new URL("/health", config.authUrl));
      expect(authHealth.status).toBe(200);

      const health = await fetch(new URL("/health", config.platformUrl));
      expect(health.status).toBe(200);

      const oauth = await CloudOAuthFlow.create(config.authUrl, runId);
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
        expect.arrayContaining(expectedTools),
      );

      const created = await client.callTool("apps.create", {
        workspace_id: workspace.publicId,
        name: `Cloud acceptance ${runId}`,
        idempotency_key: crypto.randomUUID(),
      });
      const appId = stringField(created, "id");
      world.appId = parseId("app", appId);

      world.github = await GitHubRepositoryFixture.connect(
        config.github,
        `app-${world.appId}`,
      );
      const originalSha = await world.github.branchSha();

      // Concurrent workspace.ensure calls converge safely to a ready workspace
      const [ensured1, ensured2] = await Promise.all([
        client.callTool("workspace.ensure", { app_id: appId }),
        client.callTool("workspace.ensure", { app_id: appId }),
      ]);
      expect(providerFieldNames(ensured1)).toEqual([]);
      expect(providerFieldNames(ensured2)).toEqual([]);
      expect(ensured1).toMatchObject({
        workspace: { status: "ready" },
      });
      expect(ensured2).toMatchObject({
        workspace: { status: "ready" },
      });
      expect(stringField(ensured1, "preview_url")).toMatch(
        /^https:\/\/[^/]+\/s\/v1\./,
      );
      expect(stringField(ensured2, "preview_url")).toMatch(
        /^https:\/\/[^/]+\/s\/v1\./,
      );
      const previewUrl = stringField(ensured1, "preview_url");

      const initial = await client.callTool("workspace.read", {
        app_id: appId,
        path: "src/App.tsx",
      });
      const initialSource = stringField(initial, "content");
      expect(initialSource).toContain("VIBEEASY_E2E_INITIAL");
      let page = await world.browser.open(previewUrl, "VIBEEASY_E2E_INITIAL");
      const probeRuntimeBootId = async () => {
        // Exercise the live preview during provider discovery; a rendered page
        // alone is not evidence that subsequent requests still reach compute.
        const response = await page.request.get(page.url(), {
          timeout: 10_000,
        });
        expect(response.status()).toBe(200);
        const result = await client.callTool("workspace.exec", {
          app_id: appId,
          argv: ["cat", "/proc/sys/kernel/random/boot_id"],
        });
        expect(result).toMatchObject({
          exit_code: 0,
          timed_out: false,
          execution_outcome: "completed",
        });
        return stringField(result, "stdout").trim();
      };
      const firstPlacement = await world.cloudflare.activePlacement(
        world.appId,
        probeRuntimeBootId,
      );

      const baselineMarker = `VIBEEASY_E2E_CHECKPOINT_${crypto.randomUUID()}`;
      const baselineSource = initialSource.replace(
        "VIBEEASY_E2E_INITIAL",
        baselineMarker,
      );
      await world.browser.assertHmr(
        page,
        client,
        appId,
        baselineSource,
        baselineMarker,
      );

      const execution = await client.callTool("workspace.exec", {
        app_id: appId,
        argv: ["node", "-e", "process.stdout.write('cloud-exec-ok')"],
      });
      expect(execution).toMatchObject({
        exit_code: 0,
        stdout: "cloud-exec-ok",
        timed_out: false,
        execution_outcome: "completed",
      });

      const checkpoint = await client.callTool("workspace.checkpoint", {
        app_id: appId,
        message: `Cloud acceptance checkpoint ${runId}`,
      });
      expect(checkpoint).toEqual({ checkpointed: true });
      const remoteSha = await world.github.branchSha();
      expect(remoteSha).not.toBe(originalSha);

      const restState = await fetch(
        new URL(`/v1/apps/${appId}/workspace`, config.platformUrl),
        { headers: { Cookie: identity.sessionCookie } },
      );
      expect(restState.status).toBe(200);
      const restBody: unknown = await restState.json();
      expect(restBody).toMatchObject({
        workspace: { workspace_id: workspace.publicId, status: "ready" },
      });
      expect(providerFieldNames(restBody)).toEqual([]);

      await world.browser.closeContext();
      await world.cloudflare.destroyPhysicalState(world.appId, firstPlacement);
      const recovered = await client.callTool("workspace.ensure", {
        app_id: appId,
      });
      page = await world.browser.open(
        stringField(recovered, "preview_url"),
        baselineMarker,
      );
      const secondPlacement = await world.cloudflare.assertReplacementPlacement(
        world.appId,
        firstPlacement,
        probeRuntimeBootId,
      );
      const recoveredSource = await client.callTool("workspace.read", {
        app_id: appId,
        path: "src/App.tsx",
      });
      expect(stringField(recoveredSource, "content")).toContain(baselineMarker);
      const dirtyMarker = `VIBEEASY_E2E_EPHEMERAL_${crypto.randomUUID()}`;
      const dirtySource = baselineSource.replace(baselineMarker, dirtyMarker);
      await world.browser.assertHmr(
        page,
        client,
        appId,
        dirtySource,
        dirtyMarker,
      );

      await world.browser.closeContext();
      await world.cloudflare.destroyPhysicalState(world.appId, secondPlacement);
      const restored = await client.callTool("workspace.ensure", {
        app_id: appId,
      });
      page = await world.browser.open(
        stringField(restored, "preview_url"),
        baselineMarker,
      );
      await world.cloudflare.assertReplacementPlacement(
        world.appId,
        secondPlacement,
        probeRuntimeBootId,
      );
      const restoredSource = await client.callTool("workspace.read", {
        app_id: appId,
        path: "src/App.tsx",
      });
      expect(stringField(restoredSource, "content")).toContain(baselineMarker);
      expect(stringField(restoredSource, "content")).not.toContain(dirtyMarker);
    });
  });
});
