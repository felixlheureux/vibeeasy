import { describe, expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { prepareBasicTestApplication } from "./basic-test-application.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
import type { RuntimeIdentity } from "./providers/cloudflare.js";

const expectedTools = [
  "workspace.status",
  "workspace.ensure",
  "workspace.read",
  "workspace.read_image",
  "workspace.write",
  "workspace.edit",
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
      const workspace = await world.postgres.personalWorkspace(identity.email);
      world.workspaceId = workspace.internalId;

      const client = world.client;
      expect((await client.listTools()).map((tool) => tool.name)).toEqual(
        expect.arrayContaining(expectedTools),
      );

      const created = await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        {
          // Supported Basic; the explicit observation/recovery application is authored below.
          template: "basic",
          name: `Cloud acceptance ${runId}`,
        },
      );
      const projectId = stringField(created, "id");
      world.projectId = parseId("project", projectId);
      // Concurrent workspace.ensure calls converge safely to a ready workspace
      const [ensured1, ensured2] = await Promise.all([
        client.callTool("workspace.ensure", {
          start_development_process: true,
          project_id: projectId,
        }),
        client.callTool("workspace.ensure", {
          start_development_process: true,
          project_id: projectId,
        }),
      ]);
      await prepareBasicTestApplication(client, projectId);
      const originalHead = await client.callTool("workspace.exec", {
        project_id: projectId,
        argv: ["git", "rev-parse", "HEAD"],
      });
      expect(originalHead).toMatchObject({
        exit_code: 0,
        timed_out: false,
        execution_outcome: "completed",
      });
      const originalSha = stringField(originalHead, "stdout").trim();
      expect(originalSha).toMatch(/^[0-9a-f]{40}$/);
      expect(providerFieldNames(ensured1)).toEqual([]);
      expect(providerFieldNames(ensured2)).toEqual([]);
      expect(Object.hasOwn(ensured1 ?? {}, "preview_url")).toBe(false);
      expect(ensured1).toMatchObject({
        workspace: { status: "ready" },
      });
      expect(ensured2).toMatchObject({
        workspace: { status: "ready" },
      });
      expect(Object.hasOwn(ensured2 ?? {}, "preview_url")).toBe(false);
      expect(ensured1.preview).toMatchObject({ status: "unknown" });
      expect(ensured2.preview).toMatchObject({ status: "unknown" });
      const previewUrl = await world.dashboardPreview.url(
        oauth.identity(),
        projectId,
      );

      const initial = await client.callTool("workspace.read", {
        project_id: projectId,
        path: "src/App.tsx",
      });
      const initialSource = stringField(initial, "content");
      expect(initialSource).toContain("VIBEEASY_E2E_INITIAL");
      let page = await world.browser.open(previewUrl, "VIBEEASY_E2E_INITIAL");

      const probeRuntimeIdentity = async (): Promise<RuntimeIdentity> => {
        // Exercise the live preview; a rendered page alone is not evidence
        // that subsequent requests still reach compute.
        const response = await page.request.get(page.url(), {
          timeout: 10_000,
        });
        expect(response.status()).toBe(200);

        const bootResult = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["cat", "/proc/sys/kernel/random/boot_id"],
        });
        expect(bootResult).toMatchObject({
          exit_code: 0,
          timed_out: false,
          execution_outcome: "completed",
        });
        const bootId = stringField(bootResult, "stdout").trim();
        expect(bootId).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
        );

        const deploymentResult = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["sh", "-c", "echo $CLOUDFLARE_DEPLOYMENT_ID"],
        });
        const deploymentRaw =
          deploymentResult &&
          typeof deploymentResult === "object" &&
          "stdout" in deploymentResult
            ? String(
                (deploymentResult as Record<string, unknown>).stdout,
              ).trim()
            : "";
        const deploymentId = deploymentRaw.length > 0 ? deploymentRaw : null;

        return { bootId, deploymentId };
      };

      const writeSentinel = async (sentinelId: string): Promise<void> => {
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: [
            "sh",
            "-c",
            `echo "${sentinelId}" > /tmp/vibeeasy-generation-sentinel`,
          ],
        });
        expect(result).toMatchObject({
          exit_code: 0,
          timed_out: false,
          execution_outcome: "completed",
        });
      };

      const assertSentinelAbsent = async (): Promise<void> => {
        const result = await client.callTool("workspace.exec", {
          project_id: projectId,
          argv: ["test", "!", "-e", "/tmp/vibeeasy-generation-sentinel"],
        });
        expect(result).toMatchObject({
          exit_code: 0,
          timed_out: false,
          execution_outcome: "completed",
        });
      };

      const assertRuntimeReplacement = (
        prior: RuntimeIdentity,
        replacement: RuntimeIdentity,
      ): void => {
        expect(replacement.bootId).not.toBe(prior.bootId);
        if (prior.deploymentId !== null && replacement.deploymentId !== null) {
          expect(replacement.deploymentId).not.toBe(prior.deploymentId);
        }
      };

      const runtimeA = await probeRuntimeIdentity();
      await world.cloudflare.observeProviderTelemetry(
        world.projectId,
        "runtime-a-ready",
      );
      const sentinelA = crypto.randomUUID();
      await writeSentinel(sentinelA);

      const baselineMarker = `VIBEEASY_E2E_CHECKPOINT_${crypto.randomUUID()}`;
      const baselineSource = initialSource.replace(
        "VIBEEASY_E2E_INITIAL",
        baselineMarker,
      );
      await world.browser.assertHmr(
        page,
        client,
        projectId,
        baselineSource,
        baselineMarker,
      );

      const execution = await client.callTool("workspace.exec", {
        project_id: projectId,
        argv: ["node", "-e", "process.stdout.write('cloud-exec-ok')"],
      });
      expect(execution).toMatchObject({
        exit_code: 0,
        stdout: "cloud-exec-ok",
        timed_out: false,
        execution_outcome: "completed",
      });

      const checkpoint = await client.callTool("workspace.checkpoint", {
        project_id: projectId,
        message: `Cloud acceptance checkpoint ${runId}`,
      });
      expect(checkpoint).toEqual({ checkpointed: true });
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
      expect(checkpointSha).not.toBe(originalSha);

      const restState = await fetch(
        new URL(`/v1/projects/${projectId}/workspace`, config.platformUrl),
        { headers: { Cookie: identity.sessionCookie } },
      );
      expect(restState.status).toBe(200);
      const restBody: unknown = await restState.json();
      expect(restBody).toMatchObject({
        workspace: { status: "ready" },
      });
      expect(providerFieldNames(restBody)).toEqual([]);

      await world.browser.closeContext();
      await world.cloudflare.destroyPhysicalState(world.projectId);
      await world.cloudflare.observeProviderTelemetry(
        world.projectId,
        "post-destroy-1",
      );

      const recovered = await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });
      expect(providerFieldNames(recovered)).toEqual([]);
      expect(Object.hasOwn(recovered ?? {}, "preview_url")).toBe(false);
      expect(recovered.preview).toMatchObject({ status: "unknown" });
      expect(recovered).toMatchObject({
        workspace: { status: "ready" },
      });
      page = await world.browser.open(
        await world.dashboardPreview.url(oauth.identity(), projectId),
        baselineMarker,
      );

      const runtimeB = await probeRuntimeIdentity();
      await world.cloudflare.observeProviderTelemetry(
        world.projectId,
        "runtime-b-ready",
      );
      assertRuntimeReplacement(runtimeA, runtimeB);
      await assertSentinelAbsent();

      const recoveredSource = await client.callTool("workspace.read", {
        project_id: projectId,
        path: "src/App.tsx",
      });
      expect(stringField(recoveredSource, "content")).toContain(baselineMarker);

      const dirtyMarker = `VIBEEASY_E2E_EPHEMERAL_${crypto.randomUUID()}`;
      const dirtySource = baselineSource.replace(baselineMarker, dirtyMarker);
      await world.browser.assertHmr(
        page,
        client,
        projectId,
        dirtySource,
        dirtyMarker,
      );
      const sentinelB = crypto.randomUUID();
      await writeSentinel(sentinelB);

      await world.browser.closeContext();
      await world.cloudflare.destroyPhysicalState(world.projectId);
      await world.cloudflare.observeProviderTelemetry(
        world.projectId,
        "post-destroy-2",
      );

      const restored = await client.callTool("workspace.ensure", {
        start_development_process: true,
        project_id: projectId,
      });
      expect(providerFieldNames(restored)).toEqual([]);
      expect(Object.hasOwn(restored ?? {}, "preview_url")).toBe(false);
      expect(restored.preview).toMatchObject({ status: "unknown" });
      expect(restored).toMatchObject({
        workspace: { status: "ready" },
      });
      page = await world.browser.open(
        await world.dashboardPreview.url(oauth.identity(), projectId),
        baselineMarker,
      );

      const runtimeC = await probeRuntimeIdentity();
      await world.cloudflare.observeProviderTelemetry(
        world.projectId,
        "runtime-c-ready",
      );
      assertRuntimeReplacement(runtimeB, runtimeC);
      await assertSentinelAbsent();

      const restoredSource = await client.callTool("workspace.read", {
        project_id: projectId,
        path: "src/App.tsx",
      });
      expect(stringField(restoredSource, "content")).toContain(baselineMarker);
      expect(stringField(restoredSource, "content")).not.toContain(dirtyMarker);
    });
  });
});
