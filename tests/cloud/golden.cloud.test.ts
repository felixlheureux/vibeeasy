import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createDb, schema } from "../../packages/db/src/index.js";
import { encodeId, newUuidV7, parseId } from "../../packages/protocol/src/index.js";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { validateCloudTestEnv } from "../../scripts/cloud-test-env.mjs";
import { CloudMcpClient, createCloudIdentity } from "./client.js";
import {
  assertContainerIsRunning,
  deleteGitHubFixture,
  fixtureName,
  githubBranchSha,
  githubRepositoryToken,
  waitForContainerStop,
} from "./providers.js";

validateCloudTestEnv();

const baseUrl = new URL(
  process.env.VIBEEASY_CLOUD_TEST_PLATFORM_URL ?? "",
).origin;
const db = createDb({
  HYPERDRIVE: {
    connectionString: process.env.VIBEEASY_CLOUD_TEST_DATABASE_URL ?? "",
  },
});

let browser: Browser | undefined;
let browserContext: BrowserContext | undefined;
let fixtureWorkspaceId: string | undefined;
let fixtureUserEmail: string | undefined;
let repositoryFixture:
  | { fullName: string; token: string }
  | undefined;

async function openPreview(previewUrl: string, expectedMarker: string) {
  await browserContext?.close();
  browser ??= await chromium.launch();
  browserContext = await browser.newContext();
  const page = await browserContext.newPage();
  await page.goto(previewUrl, { waitUntil: "networkidle", timeout: 120_000 });
  await expect
    .poll(() => page.locator("#e2e-marker").textContent(), { timeout: 60_000 })
    .toBe(expectedMarker);
  return page;
}

async function assertHmrWithoutReconstruction(
  page: Page,
  client: CloudMcpClient,
  appId: string,
  source: string,
  expectedMarker: string,
) {
  const browserMarker = await page.evaluate(() => {
    const value = crypto.randomUUID();
    (globalThis as typeof globalThis & { __vibeeasyCloudMarker?: string })
      .__vibeeasyCloudMarker = value;
    return value;
  });
  const originalUrl = page.url();

  await client.callTool("workspace.write", {
    app_id: appId,
    path: "src/App.tsx",
    content: source,
  });
  await expect
    .poll(() => page.locator("#e2e-marker").textContent(), { timeout: 60_000 })
    .toBe(expectedMarker);

  expect(page.url()).toBe(originalUrl);
  expect(
    await page.evaluate(
      () =>
        (globalThis as typeof globalThis & { __vibeeasyCloudMarker?: string })
          .__vibeeasyCloudMarker,
    ),
  ).toBe(browserMarker);
}

afterAll(async () => {
  await browserContext?.close();
  await browser?.close();

  if (repositoryFixture) {
    try {
      await deleteGitHubFixture(repositoryFixture.fullName, repositoryFixture.token);
    } catch (error) {
      process.stderr.write(
        `Cloud fixture repository cleanup failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }
  if (fixtureWorkspaceId) {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, fixtureWorkspaceId));
  }
  if (fixtureUserEmail) {
    await db.delete(schema.user).where(eq(schema.user.email, fixtureUserEmail));
  }
  await db.$client.end();
});

describe("real-cloud golden development loop", () => {
  it("proves OAuth, MCP, HMR, checkpoint durability, and destructive recovery", async () => {
    const health = await fetch(new URL("/health", baseUrl));
    expect(health.status).toBe(200);

    const identity = await createCloudIdentity(baseUrl);
    fixtureUserEmail = identity.email;
    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, identity.email),
    });
    expect(user?.id).toBeTruthy();

    fixtureWorkspaceId = newUuidV7();
    await db.insert(schema.workspaces).values({
      id: fixtureWorkspaceId,
      name: "Cloud acceptance",
      slug: `cloud-${fixtureWorkspaceId}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: fixtureWorkspaceId,
      userId: user?.id ?? "",
      role: "owner",
    });
    const workspaceId = `wsp_${encodeId(fixtureWorkspaceId)}`;

    const client = new CloudMcpClient(baseUrl, identity.accessToken);
    const listed = await client.listTools();
    const toolNames = ((listed.tools as { name?: string }[]) ?? []).map(
      (tool) => tool.name,
    );
    expect(toolNames).toEqual(
      expect.arrayContaining([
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
      ]),
    );

    const created = await client.callTool("apps.create", {
      workspace_id: workspaceId,
      name: `Cloud acceptance ${fixtureName()}`,
      idempotency_key: crypto.randomUUID(),
    });
    const appId = created.id;
    expect(typeof appId).toBe("string");
    const internalAppId = parseId("app", appId as string);
    const fullName = `${process.env.VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION}/app-${internalAppId}`;
    const repositoryToken = await githubRepositoryToken(`app-${internalAppId}`);
    repositoryFixture = { fullName, token: repositoryToken };
    const originalSha = await githubBranchSha(fullName, repositoryToken);

    const initialSource = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    expect(initialSource.content).toContain("VIBEEASY_E2E_INITIAL");

    const ensured = await client.callTool("workspace.ensure", { app_id: appId });
    expect(JSON.stringify(ensured)).not.toMatch(
      /(?:sandbox|container|repository|process_id|provider)/i,
    );
    const previewUrl = ensured.preview_url;
    expect(typeof previewUrl).toBe("string");
    await assertContainerIsRunning(internalAppId);

    const page = await openPreview(previewUrl as string, "VIBEEASY_E2E_INITIAL");
    const baselineMarker = `VIBEEASY_E2E_CHECKPOINT_${crypto.randomUUID()}`;
    const baselineSource = (initialSource.content as string).replace(
      "VIBEEASY_E2E_INITIAL",
      baselineMarker,
    );
    await assertHmrWithoutReconstruction(
      page,
      client,
      appId as string,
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
      message: "Cloud acceptance checkpoint",
    });
    const checkpointSha = await githubBranchSha(fullName, repositoryToken);
    expect(checkpointSha).not.toBe(originalSha);

    const restState = await fetch(
      new URL(`/v1/apps/${appId}/workspace`, baseUrl),
      { headers: { Cookie: identity.sessionCookie } },
    );
    expect(restState.status).toBe(200);
    const restBody = await restState.json();
    expect(restBody).toMatchObject({
      workspace: { workspace_id: workspaceId, status: "ready" },
    });
    expect(JSON.stringify(restBody)).not.toMatch(
      /(?:sandbox|container|repository|process_id|provider)/i,
    );

    await browserContext.close();
    browserContext = undefined;
    await waitForContainerStop(internalAppId);

    const recovered = await client.callTool("workspace.ensure", { app_id: appId });
    const recoveredSource = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    expect(recoveredSource.content).toContain(baselineMarker);
    const recoveredPage = await openPreview(
      recovered.preview_url as string,
      baselineMarker,
    );

    const dirtyMarker = `VIBEEASY_E2E_EPHEMERAL_${crypto.randomUUID()}`;
    const dirtySource = baselineSource.replace(baselineMarker, dirtyMarker);
    await assertHmrWithoutReconstruction(
      recoveredPage,
      client,
      appId as string,
      dirtySource,
      dirtyMarker,
    );
    await browserContext.close();
    browserContext = undefined;
    await waitForContainerStop(internalAppId);

    const restored = await client.callTool("workspace.ensure", { app_id: appId });
    const restoredSource = await client.callTool("workspace.read", {
      app_id: appId,
      path: "src/App.tsx",
    });
    expect(restoredSource.content).toContain(baselineMarker);
    expect(restoredSource.content).not.toContain(dirtyMarker);
    await openPreview(restored.preview_url as string, baselineMarker);
  });
});
