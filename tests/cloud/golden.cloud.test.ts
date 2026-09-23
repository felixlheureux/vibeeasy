import { afterAll, describe, expect, it } from "vitest";
import { parseId } from "../../packages/protocol/src/index.js";
import { PreviewBrowser } from "./browser.js";
import { cloudTestConfig } from "./config.js";
import { createRunId, runCleanup } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { authorizeCloudIdentity } from "./oauth.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import { GitHubRepositoryFixture } from "./providers/github.js";
import { PostgresFixture } from "./providers/postgres.js";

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
const browser = new PreviewBrowser();
const postgres = new PostgresFixture(config);
const cloudflare = new CloudflareFixture(config.cloudflare);

let client: CloudMcpClient | undefined;
let github: GitHubRepositoryFixture | undefined;
let fixtureUserEmail: string | undefined;
let fixtureWorkspaceId: string | undefined;
let fixtureAppId: string | undefined;
let lastContainerGeneration: string | undefined;

const cleanup: Array<() => Promise<void>> = [
  () => postgres.close(),
  () =>
    fixtureAppId && lastContainerGeneration
      ? cloudflare.waitForPhysicalStateLoss(
          fixtureAppId,
          lastContainerGeneration,
        )
      : Promise.resolve(),
  () => github?.delete() ?? Promise.resolve(),
  () =>
    postgres.cleanup({
      appId: fixtureAppId,
      workspaceId: fixtureWorkspaceId,
      userEmail: fixtureUserEmail,
    }),
  () => client?.close() ?? Promise.resolve(),
  () => browser.close(),
];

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

afterAll(async () => {
  await runCleanup(cleanup);
});

describe("real-cloud golden development loop", () => {
  it("proves OAuth, MCP, HMR, checkpoint durability, and physical-state recovery", async () => {
    const authHealth = await fetch(new URL("/health", config.authUrl));
    expect(authHealth.status).toBe(200);

    const health = await fetch(new URL("/health", config.platformUrl));
    expect(health.status).toBe(200);

    const identity = await authorizeCloudIdentity(
      config.authUrl,
      config.platformUrl,
      runId,
    );
    fixtureUserEmail = identity.email;
    const workspace = await postgres.createPersonalWorkspace(
      identity.email,
      runId,
    );
    fixtureWorkspaceId = workspace.internalId;

    client = await CloudMcpClient.connect(
      config.platformUrl,
      identity.accessToken,
    );
    expect((await client.listTools()).map((tool) => tool.name)).toEqual(
      expect.arrayContaining(expectedTools),
    );

    const created = await client.callTool("apps.create", {
      workspace_id: workspace.publicId,
      name: `Cloud acceptance ${runId}`,
      idempotency_key: crypto.randomUUID(),
    });
    const appId = stringField(created, "id");
    fixtureAppId = parseId("app", appId);

    github = await GitHubRepositoryFixture.connect(
      config.github,
      `app-${fixtureAppId}`,
    );
    const originalSha = await github.branchSha();

    const ensured = await client.callTool("workspace.ensure", {
      app_id: appId,
    });
    expect(providerFieldNames(ensured)).toEqual([]);
    const previewUrl = stringField(ensured, "preview_url");
    const firstGeneration = await cloudflare.runningGeneration(fixtureAppId);
    lastContainerGeneration = firstGeneration;

    const initial = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    const initialSource = stringField(initial, "content");
    expect(initialSource).toContain("VIBEEASY_E2E_INITIAL");
    const page = await browser.open(previewUrl, "VIBEEASY_E2E_INITIAL");

    const baselineMarker = `VIBEEASY_E2E_CHECKPOINT_${crypto.randomUUID()}`;
    const baselineSource = initialSource.replace(
      "VIBEEASY_E2E_INITIAL",
      baselineMarker,
    );
    await browser.assertHmr(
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

    await client.callTool("workspace.checkpoint", {
      app_id: appId,
      message: `Cloud acceptance checkpoint ${runId}`,
    });
    expect(await github.branchSha()).not.toBe(originalSha);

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

    await browser.closeContext();
    await cloudflare.waitForPhysicalStateLoss(fixtureAppId, firstGeneration);
    const recovered = await client.callTool("workspace.ensure", {
      app_id: appId,
    });
    lastContainerGeneration = await cloudflare.assertReplacementRunning(
      fixtureAppId,
      firstGeneration,
    );
    const recoveredSource = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    expect(stringField(recoveredSource, "content")).toContain(baselineMarker);
    const recoveredPage = await browser.open(
      stringField(recovered, "preview_url"),
      baselineMarker,
    );

    const secondGeneration = await cloudflare.runningGeneration(fixtureAppId);
    lastContainerGeneration = secondGeneration;
    const dirtyMarker = `VIBEEASY_E2E_EPHEMERAL_${crypto.randomUUID()}`;
    const dirtySource = baselineSource.replace(baselineMarker, dirtyMarker);
    await browser.assertHmr(
      recoveredPage,
      client,
      appId,
      dirtySource,
      dirtyMarker,
    );

    await browser.closeContext();
    await cloudflare.waitForPhysicalStateLoss(fixtureAppId, secondGeneration);
    const restored = await client.callTool("workspace.ensure", {
      app_id: appId,
    });
    lastContainerGeneration = await cloudflare.assertReplacementRunning(
      fixtureAppId,
      secondGeneration,
    );
    const restoredSource = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    expect(stringField(restoredSource, "content")).toContain(baselineMarker);
    expect(stringField(restoredSource, "content")).not.toContain(dirtyMarker);
    await browser.open(stringField(restored, "preview_url"), baselineMarker);
  });
});
