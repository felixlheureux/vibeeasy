import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7 } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import { AppsService } from "../src/apps/service.js";
import type { Env } from "../src/env.js";
import type { VibeEasyError } from "../src/errors.js";
import { requestTelemetry, type Telemetry } from "../src/observability.js";
import type { SandboxInstance } from "../src/sandbox/runtime.js";
import { SandboxService } from "../src/sandbox/service.js";
import type { WorkspaceManager } from "../src/sandbox/workspace.js";

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const fixtureIds: Array<{ workspaceId: string; actorId: string }> = [];
const testRepoNumber = 999;

afterAll(async () => {
  for (const { workspaceId, actorId } of fixtureIds) {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
  }
  await db.$client.end();
});

async function createTestServices(options?: {
  omitRepository?: boolean;
  repositoryNumber?: number | null;
  commandTimedOut?: boolean;
  telemetry?: Telemetry;
}) {
  const testAppId = newUuidV7();
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const actor = { userId: actorId };
  const testFullName = `vibeeasy/app-${testAppId}`;
  fixtureIds.push({ workspaceId, actorId });
  await db.insert(schema.user).values({
    id: actorId,
    name: "Sandbox test actor",
    email: `${actorId}@example.invalid`,
  });
  await db.insert(schema.workspaces).values({
    id: workspaceId,
    name: "Sandbox test workspace",
    slug: `test-${workspaceId}`,
  });
  await db.insert(schema.workspaceMembers).values({
    workspaceId,
    userId: actorId,
    role: "owner",
  });
  await db.insert(schema.apps).values({
    id: testAppId,
    workspaceId,
    name: "Sandbox test app",
    slug: "sandbox-test-app",
  });
  if (!options?.omitRepository) {
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      appId: testAppId,
      fullName: testFullName,
      providerRepositoryNumber:
        options?.repositoryNumber === undefined
          ? testRepoNumber
          : options.repositoryNumber,
    });
  }
  const apps = new AppsService(db, {
    ensureRepository: async () => {
      throw new Error("Repository provisioning is outside this test");
    },
  });
  const mockSandbox = {
    setKeepAlive: vi.fn(async () => {}),
    readFile: vi.fn(async () => ({ content: btoa("hello") })),
    writeFile: vi.fn(async () => {}),
    mkdir: vi.fn(async () => {}),
    exec: vi.fn(async () => ({
      output: vi.fn(async () => ({
        exitCode: 0,
        stdout: "",
        stderr: "",
        timedOut: options?.commandTimedOut ?? false,
        truncated: false,
      })),
      id: "proc-1",
      kill: vi.fn(),
    })),
    listFiles: vi.fn(async () => ({ files: [] })),
    listProcesses: vi.fn(async () => []),
    getProcess: vi.fn(),
  } as unknown as SandboxInstance;
  const sandboxForApp = vi.fn(() => mockSandbox);
  const workspace = {
    inspect: vi.fn(async () => ({
      status: "cold" as const,
      branch: "vibeeasy/dev",
      head_sha: null,
      dev_process_id: null,
      dev_process_pid: null,
      dev_process_port: null,
    })),
    ensure: vi.fn(async () => ({
      status: "ready" as const,
      branch: "vibeeasy/dev",
      head_sha: "a".repeat(40),
      dev_process_id: "process-1",
      dev_process_pid: 1,
      dev_process_port: 5173,
    })),
    checkpoint: vi.fn(async () => ({
      commit_sha: "a".repeat(40),
      branch: "vibeeasy/dev",
    })),
    hydrate: vi.fn(async () => {}),
  } satisfies Pick<
    WorkspaceManager,
    "inspect" | "ensure" | "checkpoint" | "hydrate"
  >;

  const appPublicId = `app_${encodeId(testAppId)}`;

  const service = new SandboxService(
    db,
    apps,
    {
      SANDBOX_ACCESS_SECRET: "test-secret",
      SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
    } as Env,
    sandboxForApp,
    workspace,
    options?.telemetry,
  );

  return {
    service,
    actor,
    workspace,
    mockSandbox,
    sandboxForApp,
    appPublicId,
    testFullName,
    workspaceId,
  };
}

describe("sandbox hydration semantics", () => {
  it("state() does NOT call hydrate (observation-only)", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.state(actor, appPublicId);
    expect(workspace.hydrate).not.toHaveBeenCalled();
    expect(workspace.inspect).toHaveBeenCalledTimes(1);
  });

  it("readFile() calls hydrate before reading", async () => {
    const { service, actor, workspace, appPublicId, testFullName } =
      await createTestServices();
    await service.readFile(actor, appPublicId, "src/index.ts");
    expect(workspace.hydrate).toHaveBeenCalledTimes(1);
    expect(workspace.hydrate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        repository_full_name: testFullName,
        branch: "vibeeasy/dev",
        repository_id: testRepoNumber,
      }),
    );
  });

  it("writeFile() calls hydrate before writing", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.writeFile(
      actor,
      appPublicId,
      "src/index.ts",
      new Uint8Array([104]),
    );
    expect(workspace.hydrate).toHaveBeenCalledTimes(1);
  });

  it("exec() calls hydrate before running command", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.exec(actor, appPublicId, ["echo", "hello"]);
    expect(workspace.hydrate).toHaveBeenCalledTimes(1);
  });

  it("exec() reports unknown outcome when a command times out", async () => {
    const { service, actor, appPublicId } = await createTestServices({
      commandTimedOut: true,
    });
    await expect(
      service.exec(actor, appPublicId, ["echo", "hello"]),
    ).rejects.toMatchObject({
      code: "execution.outcome_unknown",
      definition: { retry: "inspect_first" },
    });
  });

  it("checkpoint() calls hydrate before checkpointing", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.checkpoint(actor, appPublicId, "test checkpoint");
    expect(workspace.hydrate).toHaveBeenCalledTimes(1);
    expect(workspace.checkpoint).toHaveBeenCalledTimes(1);
  });

  it("emits correlated workspace spans and checkpoint events without customer output", async () => {
    const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const telemetry = requestTelemetry(
      undefined,
      "req_test",
      "operation-test",
      sink,
    );
    const { service, actor, appPublicId, workspaceId } =
      await createTestServices({ telemetry });
    await service.ensure(actor, appPublicId);
    await service.checkpoint(actor, appPublicId, "private source description");
    expect(sink.log.mock.calls.map(([entry]) => entry.event)).toEqual([
      "workspace.ensure",
      "workspace.ready",
      "workspace.checkpoint",
      "checkpoint.completed",
    ]);
    expect(sink.log.mock.calls[0]?.[0]).toMatchObject({
      request_id: "req_test",
      operation_id: "operation-test",
      app_id: appPublicId,
      workspace_id: `wsp_${encodeId(workspaceId)}`,
      outcome: "succeeded",
    });
    expect(JSON.stringify(sink.log.mock.calls)).not.toContain(
      "private source description",
    );
  });

  it("ensure() does NOT call hydrate separately (ensure does its own hydration)", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    const result = await service.ensure(actor, appPublicId);
    expect(result.sandbox_url).toMatch(
      /^https:\/\/sandbox\.vibeeasy\.dev\/s\/[^/]+\/$/,
    );
    // ensure calls workspace.ensure() which handles hydration internally
    expect(workspace.hydrate).not.toHaveBeenCalled();
    expect(workspace.ensure).toHaveBeenCalledTimes(1);
  });

  it("throws APP_PROVISIONING when repository metadata is missing", async () => {
    const { service, actor, appPublicId } = await createTestServices({
      omitRepository: true,
    });
    await expect(
      service.readFile(actor, appPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "app.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
  });

  it("throws APP_PROVISIONING when providerRepositoryNumber is missing", async () => {
    const { service, actor, appPublicId } = await createTestServices({
      repositoryNumber: null,
    });
    await expect(
      service.readFile(actor, appPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "app.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
  });

  it("logs() does NOT call hydrate (observation-only)", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.logs(actor, appPublicId);
    expect(workspace.hydrate).not.toHaveBeenCalled();
  });

  it("processes() does NOT call hydrate (observation-only)", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.processes(actor, appPublicId);
    expect(workspace.hydrate).not.toHaveBeenCalled();
  });

  it("authorizedWorkspace passes repository_id to hydrate spec", async () => {
    const { service, actor, workspace, appPublicId } =
      await createTestServices();
    await service.checkpoint(actor, appPublicId);
    const calls = workspace.hydrate.mock.calls as unknown[][];
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[1]).toMatchObject({
      repository_id: testRepoNumber,
    });
  });
});
