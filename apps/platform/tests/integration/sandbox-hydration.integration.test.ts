import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import { encodeId, formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import type { Env } from "../../src/env.js";
import type { VibeEasyError } from "../../src/errors.js";
import { createWorkspaceCoordinator } from "../../src/ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../../src/ide/preview-token.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { requestTelemetry, type Telemetry } from "../../src/observability.js";
import { ProjectsService } from "../../src/projects/service.js";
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

const testRepoNumber = 12345;
const fixtureIds: { workspaceId: string; actorId: string }[] = [];

afterAll(async () => {
  for (const { workspaceId, actorId } of fixtureIds) {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
  }
  await db.$client.end();
});

function coordinatorBinding() {
  const states = new Map<string, LeaseState>();
  const sourceGenerations = new Map<string, number>();
  const acquire = vi.fn(async (projectId: string, ticket: string) => {
    const current = states.get(projectId) ?? {
      active: null,
      waiters: [],
      currentEpoch: 0,
      needsRecycle: false,
    };
    const next = acquireLease(current, ticket, Date.now(), () =>
      crypto.randomUUID(),
    );
    states.set(projectId, next.state);
    return next.result.status === "waiting"
      ? { ...next.result, retryAfterMs: 1 }
      : next.result;
  });
  const release = vi.fn(async (projectId: string, token: string) => {
    const current = states.get(projectId) ?? {
      active: null,
      waiters: [],
      currentEpoch: 0,
      needsRecycle: false,
    };
    const next = releaseLease(current, token, Date.now());
    states.set(projectId, next.state);
    return next.released;
  });
  const binding = {
    idFromName: (name: string) => name,
    get: (projectId: string) => ({
      acquire: (ticket: string) => acquire(projectId, ticket),
      heartbeat: vi.fn(async () => true),
      release: (token: string) => release(projectId, token),
      sourceGeneration: async (token: string) =>
        states.get(projectId)?.active?.token === token
          ? (sourceGenerations.get(projectId) ?? 0)
          : null,
      advanceSourceGeneration: async (token: string) => {
        if (states.get(projectId)?.active?.token !== token) return null;
        const next = (sourceGenerations.get(projectId) ?? 0) + 1;
        sourceGenerations.set(projectId, next);
        return next;
      },
    }),
  } as unknown as Env["PROJECT_COORDINATOR"];
  return { binding, acquire, release };
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function createTestServices(options?: {
  omitRepository?: boolean;
  repositoryNumber?: number | null;
  commandTimedOut?: boolean;
  telemetry?: Telemetry;
  coordinator?: ReturnType<typeof coordinatorBinding>;
  quotaPolicy?: QuotaPolicy;
  runtimeConfig?: RuntimeConfig;
}) {
  const testProjectId = newUuidV7();
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const actor = { userId: actorId };
  const testFullName = `vibeeasy/project-${testProjectId}`;
  const snapshotId = newUuidV7();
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
  await db.insert(schema.projects).values({
    id: testProjectId,
    workspaceId,
    name: "Sandbox test project",
    slug: "sandbox-test-project",
  });
  await db.insert(schema.developmentDbSnapshots).values({
    id: snapshotId,
    projectId: testProjectId,
    objectKey: `development-db/v1/${testProjectId}/${"b".repeat(64)}.sql`,
    sha256: "b".repeat(64),
    sizeBytes: 10,
    formatVersion: 1,
    status: "ready",
    readyAt: new Date(),
  });
  if (!options?.omitRepository) {
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId: testProjectId,
      fullName: testFullName,
      providerRepositoryNumber:
        options?.repositoryNumber === undefined
          ? testRepoNumber
          : options.repositoryNumber,
    });
  }
  const projects = new ProjectsService(db, {
    ensureRepository: async () => {
      throw new Error("Repository provisioning is outside this test");
    },
  });
  const mockSandbox = {
    setKeepAlive: vi.fn(async () => {}),
    readFile: vi.fn(async () => ({ content: btoa("hello") })),
    writeFile: vi.fn(async () => {}),
    mkdir: vi.fn(async () => {}),
    exec: vi.fn(async (argv: string[]) => ({
      output: vi.fn(async () => ({
        exitCode: 0,
        stdout:
          argv[0] === "node" && argv[1] === "-e"
            ? JSON.stringify({ files: [], truncated: false })
            : "",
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
  const sandboxForProject = vi.fn(() => mockSandbox);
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
    prepareLocalCheckpoint: vi.fn(async () => ({
      commitSha: "a".repeat(40),
      wasRunning: false,
    })),
    publishPreparedCheckpoint: vi.fn(async () => ({
      commit_sha: "a".repeat(40),
      branch: "vibeeasy/dev",
    })),
    resumeAfterCheckpoint: vi.fn(async () => {}),
    prepare: vi.fn(async () => ({
      warm: false,
      container_ready_ms: 0,
      git_policy_ms: 0,
      git_hydrate_ms: 0,
      dependency_install_ms: 0,
    })),
  } satisfies Pick<
    WorkspaceManager,
    | "inspect"
    | "ensure"
    | "prepare"
    | "prepareLocalCheckpoint"
    | "publishPreparedCheckpoint"
    | "resumeAfterCheckpoint"
  >;

  const projectPublicId = formatProjectId(testProjectId);
  const coordinator = options?.coordinator ?? coordinatorBinding();

  const env = {
    SANDBOX_ACCESS_SECRET: "test-secret",
    SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
    PROJECT_COORDINATOR: coordinator.binding,
  } as Env;
  const service = new HeadlessIdeService(
    db,
    projects,
    new CloudflareWorkspaceRuntime(env, sandboxForProject, workspace),
    createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
    createPreviewUrlIssuer({
      sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
      sandboxHostname: env.SANDBOX_HOSTNAME,
    }),
    options?.telemetry,
    options?.quotaPolicy,
    options?.runtimeConfig,
    undefined,
    { create: async () => ({ id: snapshotId }), verify: async () => {} },
  );

  return {
    service,
    actor,
    workspace,
    mockSandbox,
    sandboxForProject,
    projectPublicId,
    testFullName,
    workspaceId,
    coordinator,
  };
}

describe("sandbox hydration semantics", () => {
  it.each(["state", "logs", "processes"] as const)(
    "%s observes without hydrating",
    async (operation) => {
      const { service, actor, workspace, projectPublicId } =
        await createTestServices();
      const result = await service[operation](actor, projectPublicId);
      if (operation === "state")
        expect(result).toEqual({ workspace: { status: "cold" } });
      expect(workspace.ensure).not.toHaveBeenCalled();
      expect(workspace.prepare).not.toHaveBeenCalled();
    },
  );

  it("observation operations do not acquire a lease", async () => {
    const { service, actor, projectPublicId, coordinator } =
      await createTestServices();
    await service.state(actor, projectPublicId);
    await service.logs(actor, projectPublicId);
    await service.processes(actor, projectPublicId);
    expect(coordinator.acquire).not.toHaveBeenCalled();
  });

  it("leases ensure and listFiles through their workspace work", async () => {
    const { service, actor, projectPublicId, coordinator, workspace } =
      await createTestServices();
    await service.ensure(actor, projectPublicId);
    await service.listFiles(actor, projectPublicId);
    expect(coordinator.acquire).toHaveBeenCalledTimes(2);
    expect(coordinator.release).toHaveBeenCalledTimes(2);
    expect(workspace.ensure).toHaveBeenCalledOnce();
    expect(workspace.prepare).toHaveBeenCalledOnce();
  });

  it("serializes concurrent writes through the entire file operation", async () => {
    const { service, actor, projectPublicId, mockSandbox, coordinator } =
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
      projectPublicId,
      "first",
      new Uint8Array(),
    );
    await firstEntered.promise;
    const second = service.writeFile(
      actor,
      projectPublicId,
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
    const {
      service,
      actor,
      projectPublicId,
      workspace,
      mockSandbox,
      coordinator,
    } = await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(workspace.publishPreparedCheckpoint).mockImplementationOnce(
      async () => {
        entered.resolve();
        await finish.promise;
        return { commit_sha: "a".repeat(40), branch: "vibeeasy/dev" };
      },
    );
    const checkpoint = service.checkpoint(actor, projectPublicId);
    await entered.promise;
    const exec = service.exec(actor, projectPublicId, ["echo", "hello"]);
    await vi.waitFor(() =>
      expect(coordinator.acquire.mock.calls.length).toBeGreaterThan(1),
    );
    expect(mockSandbox.exec).not.toHaveBeenCalled();
    finish.resolve();
    await Promise.all([checkpoint, exec]);
    expect(mockSandbox.exec).toHaveBeenCalled();
  });

  it("serializes cold read hydration and releases after failure", async () => {
    const { service, actor, projectPublicId, workspace, coordinator } =
      await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(workspace.prepare).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
      throw new Error("hydration failed");
    });
    const read = service.readFile(actor, projectPublicId, "first");
    await entered.promise;
    const write = service.writeFile(
      actor,
      projectPublicId,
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

  it("allows different projects to operate independently", async () => {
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
      first.projectPublicId,
      "first",
    );
    await entered.promise;
    await second.service.readFile(
      second.actor,
      second.projectPublicId,
      "second",
    );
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
        projectPublicId,
        testFullName,
        mockSandbox,
      } = await createTestServices();
      const actions = {
        readFile: () =>
          service.readFile(actor, projectPublicId, "src/index.ts"),
        writeFile: () =>
          service.writeFile(
            actor,
            projectPublicId,
            "src/index.ts",
            new Uint8Array([104]),
          ),
        exec: () => service.exec(actor, projectPublicId, ["echo", "hello"]),
        checkpoint: () =>
          service.checkpoint(actor, projectPublicId, "test checkpoint"),
      };
      await actions[operation]();
      if (operation === "checkpoint") {
        expect(workspace.prepareLocalCheckpoint).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            repository_full_name: testFullName,
            branch: "vibeeasy/dev",
            repository_id: testRepoNumber,
          }),
          "test checkpoint",
          expect.anything(),
          undefined,
        );
      } else {
        expect(workspace.prepare).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            repository_full_name: testFullName,
            branch: "vibeeasy/dev",
            repository_id: testRepoNumber,
          }),
          expect.anything(),
        );
      }
      if (operation === "readFile")
        expect(mockSandbox.readFile).toHaveBeenCalled();
      if (operation === "writeFile")
        expect(mockSandbox.writeFile).toHaveBeenCalled();
      if (operation === "exec") expect(mockSandbox.exec).toHaveBeenCalled();
      if (operation === "checkpoint")
        expect(workspace.prepareLocalCheckpoint).toHaveBeenCalled();
    },
  );

  it("exec() reports unknown outcome when a command times out", async () => {
    const { service, actor, projectPublicId } = await createTestServices({
      commandTimedOut: true,
    });
    await expect(
      service.exec(actor, projectPublicId, ["echo", "hello"]),
    ).resolves.toMatchObject({
      timed_out: true,
      execution_outcome: "unknown",
    });
  });

  it("passes service quota policy limits to Sandbox execution", async () => {
    const quotaPolicy: QuotaPolicy = {
      ...DEFAULT_QUOTA_POLICY,
      workspace: {
        ...DEFAULT_QUOTA_POLICY.workspace,
        maxOutputBytes: 7,
      },
    };
    const runtimeConfig: RuntimeConfig = {
      ...DEFAULT_RUNTIME_CONFIG,
      workspace: {
        ...DEFAULT_RUNTIME_CONFIG.workspace,
        commandTimeoutMs: 1_500,
      },
      operations: {
        ...DEFAULT_RUNTIME_CONFIG.operations,
        defaultOperationTimeoutMs: 5_000,
        minOperationHeadroomMs: 100,
      },
    };
    const { service, actor, projectPublicId, mockSandbox } =
      await createTestServices({ quotaPolicy, runtimeConfig });
    await service.exec(actor, projectPublicId, ["echo", "hello"]);
    expect(mockSandbox.exec).toHaveBeenCalledWith(
      ["echo", "hello"],
      expect.objectContaining({ timeout: 1_500 }),
    );
    const process = await vi.mocked(mockSandbox.exec).mock.results[0]?.value;
    expect(process?.output).toHaveBeenCalledWith(
      expect.objectContaining({ maxBytes: 7 }),
    );
  });

  it("emits correlated workspace spans and checkpoint events without customer output", async () => {
    const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const telemetry = requestTelemetry(
      undefined,
      "req_test",
      "operation-test",
      sink,
    );
    const { service, actor, projectPublicId, workspaceId } =
      await createTestServices({ telemetry });
    await service.ensure(actor, projectPublicId);
    await service.checkpoint(
      actor,
      projectPublicId,
      "private source description",
    );
    expect(sink.log.mock.calls.map(([entry]) => entry.event)).toEqual([
      "workspace.ensure",
      "workspace.ready",
      "workspace.checkpoint",
      "checkpoint.completed",
    ]);
    expect(sink.log.mock.calls[0]?.[0]).toMatchObject({
      request_id: "req_test",
      operation_id: "operation-test",
      project_id: projectPublicId,
      workspace_id: `wsp_${encodeId(workspaceId)}`,
      outcome: "succeeded",
    });
    expect(JSON.stringify(sink.log.mock.calls)).not.toContain(
      "private source description",
    );
  });

  it("ensure() does not call prepare separately (ensure owns preparation)", async () => {
    const { service, actor, workspace, projectPublicId } =
      await createTestServices();
    const result = await service.ensure(actor, projectPublicId);
    expect(result.preview_url).toMatch(
      /^https:\/\/sandbox\.vibeeasy\.dev\/s\/[^/]+\/$/,
    );
    expect(result).not.toHaveProperty("sandbox_url");
    expect(result.workspace).toEqual({
      status: "ready",
    });
    // ensure calls workspace.ensure() which handles hydration internally
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(workspace.ensure).toHaveBeenCalled();
  });

  it("throws PROJECT_PROVISIONING when repository metadata is missing", async () => {
    const {
      service,
      actor,
      projectPublicId,
      mockSandbox,
      workspace,
      coordinator,
    } = await createTestServices({
      omitRepository: true,
    });
    await expect(
      service.readFile(actor, projectPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "project.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(mockSandbox.readFile).not.toHaveBeenCalled();
    expect(coordinator.acquire).not.toHaveBeenCalled();
  });

  it("throws PROJECT_PROVISIONING when providerRepositoryNumber is missing", async () => {
    const { service, actor, projectPublicId, mockSandbox, workspace } =
      await createTestServices({
        repositoryNumber: null,
      });
    await expect(
      service.readFile(actor, projectPublicId, "src/index.ts"),
    ).rejects.toMatchObject({
      code: "project.provisioning",
      status: 409,
    } satisfies Partial<VibeEasyError>);
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(mockSandbox.readFile).not.toHaveBeenCalled();
  });
});
