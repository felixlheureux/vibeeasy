import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7 } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import { AppsService } from "../../src/apps/service.js";
import type { Env } from "../../src/env.js";
import type { VibeEasyError } from "../../src/errors.js";
import { createWorkspaceCoordinator } from "../../src/ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../../src/ide/preview-token.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { requestTelemetry, type Telemetry } from "../../src/observability.js";
import {
  acquireLease,
  type LeaseState,
  releaseLease,
} from "../../src/sandbox/coordinator-lease.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { SandboxInstance } from "../../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const fixtureIds: Array<{ workspaceId: string; actorId: string }> = [];
const testRepoNumber = 999;

function coordinatorBinding() {
  const states = new Map<string, LeaseState>();
  const acquire = vi.fn(async (appId: string, ticket: string) => {
    const current = states.get(appId) ?? { active: null, waiters: [] };
    const next = acquireLease(current, ticket, Date.now(), () =>
      crypto.randomUUID(),
    );
    states.set(appId, next.state);
    return next.result.status === "waiting"
      ? { ...next.result, retryAfterMs: 1 }
      : next.result;
  });
  const release = vi.fn(async (appId: string, token: string) => {
    const current = states.get(appId) ?? { active: null, waiters: [] };
    const next = releaseLease(current, token, Date.now());
    states.set(appId, next.state);
    return next.released;
  });
  const binding = {
    idFromName: (name: string) => name,
    get: (appId: string) => ({
      acquire: (ticket: string) => acquire(appId, ticket),
      release: (token: string) => release(appId, token),
    }),
  } as unknown as Env["APP_COORDINATOR"];
  return { binding, acquire, release };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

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
  coordinator?: ReturnType<typeof coordinatorBinding>;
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
    prepare: vi.fn(async () => ({
      warm: false,
      container_ready_ms: 0,
      git_policy_ms: 0,
      git_hydrate_ms: 0,
      dependency_install_ms: 0,
    })),
  } satisfies Pick<
    WorkspaceManager,
    "inspect" | "ensure" | "checkpoint" | "prepare"
  >;

  const appPublicId = `app_${encodeId(testAppId)}`;
  const coordinator = options?.coordinator ?? coordinatorBinding();

  const env = {
    SANDBOX_ACCESS_SECRET: "test-secret",
    SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
    APP_COORDINATOR: coordinator.binding,
  } as Env;
  const service = new HeadlessIdeService(
    db,
    apps,
    new CloudflareWorkspaceRuntime(env, sandboxForApp, workspace),
    createWorkspaceCoordinator(env.APP_COORDINATOR),
    createPreviewUrlIssuer({
      sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
      sandboxHostname: env.SANDBOX_HOSTNAME,
    }),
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
    coordinator,
  };
}

describe("sandbox hydration semantics", () => {
  it.each(["state", "logs", "processes"] as const)(
    "%s observes without hydrating",
    async (operation) => {
      const { service, actor, workspace, appPublicId } =
        await createTestServices();
      await service[operation](actor, appPublicId);
      expect(workspace.prepare).not.toHaveBeenCalled();
    },
  );

  it("observation operations do not acquire a lease", async () => {
    const { service, actor, appPublicId, coordinator } =
      await createTestServices();
    await service.state(actor, appPublicId);
    await service.logs(actor, appPublicId);
    await service.processes(actor, appPublicId);
    expect(coordinator.acquire).not.toHaveBeenCalled();
  });

  it("leases ensure and listFiles through their workspace work", async () => {
    const { service, actor, appPublicId, coordinator, workspace } =
      await createTestServices();
    await service.ensure(actor, appPublicId);
    await service.listFiles(actor, appPublicId);
    expect(coordinator.acquire).toHaveBeenCalledTimes(2);
    expect(coordinator.release).toHaveBeenCalledTimes(2);
    expect(workspace.ensure).toHaveBeenCalledOnce();
    expect(workspace.prepare).toHaveBeenCalledOnce();
  });

  it("serializes concurrent writes through the entire file operation", async () => {
    const { service, actor, appPublicId, mockSandbox, coordinator } =
      await createTestServices();
    const firstEntered = deferred();
    const finishFirst = deferred();
    let calls = 0;
    vi.mocked(mockSandbox.writeFile).mockImplementation(async () => {
      calls++;
      if (calls === 1) {
        firstEntered.resolve();
        await finishFirst.promise;
      }
      return undefined as never;
    });
    const first = service.writeFile(
      actor,
      appPublicId,
      "first",
      new Uint8Array(),
    );
    await firstEntered.promise;
    const second = service.writeFile(
      actor,
      appPublicId,
      "second",
      new Uint8Array(),
    );
    await vi.waitFor(() =>
      expect(coordinator.acquire.mock.calls.length).toBeGreaterThan(1),
    );
    expect(calls).toBe(1);
    finishFirst.resolve();
    await Promise.all([first, second]);
    expect(calls).toBe(2);
    expect(coordinator.release).toHaveBeenCalledTimes(2);
  });

  it("keeps checkpoint and exec from overlapping", async () => {
    const { service, actor, appPublicId, workspace, mockSandbox, coordinator } =
      await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(workspace.checkpoint).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
      return { commit_sha: "a".repeat(40), branch: "vibeeasy/dev" };
    });
    const checkpoint = service.checkpoint(actor, appPublicId);
    await entered.promise;
    const exec = service.exec(actor, appPublicId, ["echo", "hello"]);
    await vi.waitFor(() =>
      expect(coordinator.acquire.mock.calls.length).toBeGreaterThan(1),
    );
    expect(mockSandbox.exec).not.toHaveBeenCalled();
    finish.resolve();
    await Promise.all([checkpoint, exec]);
    expect(mockSandbox.exec).toHaveBeenCalled();
  });

  it("serializes cold read hydration and releases after failure", async () => {
    const { service, actor, appPublicId, workspace, coordinator } =
      await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(workspace.prepare).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
      throw new Error("hydration failed");
    });
    const read = service.readFile(actor, appPublicId, "first");
    await entered.promise;
    const write = service.writeFile(
      actor,
      appPublicId,
      "second",
      new Uint8Array(),
    );
    await vi.waitFor(() =>
      expect(coordinator.acquire.mock.calls.length).toBeGreaterThan(1),
    );
    expect(workspace.prepare).toHaveBeenCalledTimes(1);
    finish.resolve();
    await expect(read).rejects.toThrow("hydration failed");
    await write;
    expect(workspace.prepare).toHaveBeenCalledTimes(2);
    expect(coordinator.release).toHaveBeenCalledTimes(2);
  });

  it("allows different apps to operate independently", async () => {
    const coordinator = coordinatorBinding();
    const first = await createTestServices({ coordinator });
    const second = await createTestServices({ coordinator });
    const entered = deferred();
    const finish = deferred();
    vi.mocked(first.workspace.prepare).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
      return {
        warm: false,
        container_ready_ms: 0,
        git_policy_ms: 0,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
      };
    });
    const read = first.service.readFile(
      first.actor,
      first.appPublicId,
      "first",
    );
    await entered.promise;
    await second.service.readFile(second.actor, second.appPublicId, "second");
    expect(second.mockSandbox.readFile).toHaveBeenCalled();
    finish.resolve();
    await read;
  });

  it.each(["readFile", "writeFile", "exec", "checkpoint"] as const)(
    "%s prepares the persisted repository before use",
    async (operation) => {
      const {
        service,
        actor,
        workspace,
        appPublicId,
        testFullName,
        mockSandbox,
      } = await createTestServices();
      const actions = {
        readFile: () => service.readFile(actor, appPublicId, "src/index.ts"),
        writeFile: () =>
          service.writeFile(
            actor,
            appPublicId,
            "src/index.ts",
            new Uint8Array([104]),
          ),
        exec: () => service.exec(actor, appPublicId, ["echo", "hello"]),
        checkpoint: () =>
          service.checkpoint(actor, appPublicId, "test checkpoint"),
      };
      await actions[operation]();
      expect(workspace.prepare).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          repository_full_name: testFullName,
          branch: "vibeeasy/dev",
          repository_id: testRepoNumber,
        }),
        expect.anything(),
      );
      if (operation === "readFile")
        expect(mockSandbox.readFile).toHaveBeenCalled();
      if (operation === "writeFile")
        expect(mockSandbox.writeFile).toHaveBeenCalled();
      if (operation === "exec") expect(mockSandbox.exec).toHaveBeenCalled();
      if (operation === "checkpoint")
        expect(workspace.checkpoint).toHaveBeenCalled();
    },
  );

  it("exec() reports unknown outcome when a command times out", async () => {
    const { service, actor, appPublicId } = await createTestServices({
      commandTimedOut: true,
    });
    await expect(
      service.exec(actor, appPublicId, ["echo", "hello"]),
    ).resolves.toMatchObject({
      timed_out: true,
      execution_outcome: "unknown",
    });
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

  it("ensure() does not call prepare separately (ensure owns preparation)", async () => {
    const { service, actor, workspace, appPublicId, workspaceId } =
      await createTestServices();
    const result = await service.ensure(actor, appPublicId);
    expect(result.preview_url).toMatch(
      /^https:\/\/sandbox\.vibeeasy\.dev\/s\/[^/]+\/$/,
    );
    expect(result).not.toHaveProperty("sandbox_url");
    expect(result.workspace.workspace_id).toBe(`wsp_${encodeId(workspaceId)}`);
    expect(result.workspace).toEqual({
      workspace_id: `wsp_${encodeId(workspaceId)}`,
      status: "ready",
    });
    // ensure calls workspace.ensure() which handles hydration internally
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(workspace.ensure).toHaveBeenCalled();
  });

  it("throws APP_PROVISIONING when repository metadata is missing", async () => {
    const { service, actor, appPublicId, mockSandbox, workspace, coordinator } =
      await createTestServices({
        omitRepository: true,
      });
    await expect(
      service.readFile(actor, appPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "app.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(mockSandbox.readFile).not.toHaveBeenCalled();
    expect(coordinator.acquire).not.toHaveBeenCalled();
  });

  it("throws APP_PROVISIONING when providerRepositoryNumber is missing", async () => {
    const { service, actor, appPublicId, mockSandbox, workspace } =
      await createTestServices({
        repositoryNumber: null,
      });
    await expect(
      service.readFile(actor, appPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "app.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(mockSandbox.readFile).not.toHaveBeenCalled();
  });
});
