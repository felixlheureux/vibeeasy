import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import { encodeId, formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";
import { DevelopmentSourceBackupService } from "../../src/development-source-backups/service.js";
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import { createWorkspaceAdmission } from "../../src/ide/workspace-admission-client.js";
import { requestTelemetry, type Telemetry } from "../../src/observability.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../src/projects/templates/registry.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { ProjectSandboxStub } from "../../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

const dbHandle = await createConnectedDatabase({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const db = dbHandle.db;

const fixtureIds: { workspaceId: string; actorId: string }[] = [];

afterAll(async () => {
  for (const { workspaceId, actorId } of fixtureIds) {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
  }
  await dbHandle.close();
});

function admissionBinding() {
  const owners = new Map<
    string,
    { token: string; epoch: number; operationId: string }
  >();
  const generations = new Map<string, number>();
  const claim = vi.fn(async (projectId: string) => {
    const owner = owners.get(projectId);
    if (owner) return { status: "busy" as const, owner };
    const next = {
      token: crypto.randomUUID(),
      epoch: 1,
      operationId: crypto.randomUUID(),
    };
    owners.set(projectId, next);
    return { status: "admitted" as const, owner: next };
  });
  const release = vi.fn(async (projectId: string, token: string) => {
    if (owners.get(projectId)?.token !== token) return false;
    owners.delete(projectId);
    return true;
  });
  const binding = {
    idFromName: (name: string) => name,
    getByName: (projectId: string) => ({
      claimWorkspaceMutation: () => claim(projectId),
      releaseWorkspaceMutation: (token: string) => release(projectId, token),
      inspectWorkspaceCompletion: async () => false,
      currentSourceGeneration: async (token: string) =>
        owners.get(projectId)?.token === token
          ? (generations.get(projectId) ?? 0)
          : null,
      advanceSourceGeneration: async (token: string) => {
        if (owners.get(projectId)?.token !== token) return null;
        const next = (generations.get(projectId) ?? 0) + 1;
        generations.set(projectId, next);
        return next;
      },
    }),
  } as unknown as Env["PROJECT_SANDBOX"];
  return { binding, claim, release };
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
  commandTimedOut?: boolean;
  telemetry?: Telemetry;
  coordinator?: ReturnType<typeof admissionBinding>;
  quotaPolicy?: QuotaPolicy;
  runtimeConfig?: RuntimeConfig;
}) {
  const testProjectId = newUuidV7();
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const actor = { userId: actorId };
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
    databaseEnabled: true,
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
  const projects = new ProjectsService(db);
  const sourceRuntime = {
    captureSource: vi.fn(async () => ({
      record: {
        id: crypto.randomUUID(),
        dir: "/workspace/project" as const,
        size: 10,
        sha256: "c".repeat(64),
        format: "tar+zstd/1" as const,
      },
      commit_sha: "a".repeat(40),
    })),
    inspectSourceCapture: async () => null,
    checkpointContinuityPosition: async () => ({
      generation: crypto.randomUUID(),
      activity: 1,
    }),
    coverCheckpointContinuity: async () => true,
    verifySource: async () => {},
    restoreSource: async () => {},
  };
  const mockSandbox = {
    admitSourceContinuity: vi.fn(async () => {}),
    sourceContinuityRequiresBaseline: vi.fn(async () => true),
    readSource: vi.fn(async () => new TextEncoder().encode("hello")),
    writeSource: vi.fn(async () => {}),
    runCommand: vi.fn(async ({ argv }: { argv: string[] }) => ({
      kind: "result",
      exit_code: 0,
      stdout:
        argv[0] === "node" && argv[1] === "-e"
          ? JSON.stringify({ files: [], truncated: false })
          : "",
      stderr: "",
      timed_out: options?.commandTimedOut ?? false,
      execution_outcome: options?.commandTimedOut ? "unknown" : "completed",
      truncated: false,
    })),
    startCommand: vi.fn(async (_input: unknown, executionId: string) => ({
      executionId,
      status: "terminal" as const,
      commandStatus: options?.commandTimedOut ? "timed_out" : "exited",
      activity: "settled" as const,
      executionOutcome: options?.commandTimedOut
        ? ("unknown" as const)
        : ("completed" as const),
      exitCode: options?.commandTimedOut ? null : 0,
      signal: null,
      outputFailure: false,
      truncated: false,
      stdout: "",
      stderr: "",
      stdoutCursor: 0,
      stderrCursor: 0,
    })),
    inspectRole: vi.fn(async () => null),
    roleLogs: vi.fn(async () => ({
      process_id: null,
      stdout: "",
      stderr: "",
      truncated: false,
      status: "not_running",
    })),
  } as unknown as ProjectSandboxStub;
  const sandboxForProject = vi.fn(() => mockSandbox);
  const workspace = {
    inspect: vi.fn(async () => ({
      status: "cold" as const,
      branch: "vibeeasy/dev",
      head_sha: null,
      dev_process_id: null,
      dev_process_pid: null,
      dev_process_port: null,
      compute: "cold" as const,
      source: "cold" as const,
      dev_process: "not_running" as const,
      semantic_process: "not_running" as const,
      command: { status: "idle" as const },
      observed_at: 123,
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
      databaseUsed: true,
    })),
    resumeAfterCheckpoint: vi.fn(async () => {}),
    prepare: vi.fn(async () => ({
      warm: false,
      container_ready_ms: 0,
      source_hydrate_ms: 0,
      dependency_install_ms: 0,
    })),
  } satisfies Pick<
    WorkspaceManager,
    | "inspect"
    | "ensure"
    | "prepare"
    | "prepareLocalCheckpoint"
    | "resumeAfterCheckpoint"
  >;

  const projectPublicId = formatProjectId(testProjectId);
  const coordinator = options?.coordinator ?? admissionBinding();

  const env = {
    PROJECT_SANDBOX: coordinator.binding,
  } as Env;
  const service = new AdmittedIdeOperations(
    db,
    projects,
    new CloudflareWorkspaceRuntime(env, sandboxForProject, workspace),
    createWorkspaceAdmission(env.PROJECT_SANDBOX),
    options?.telemetry,
    options?.quotaPolicy,
    options?.runtimeConfig,
    undefined,
    { create: async () => ({ id: snapshotId }), verify: async () => {} },
    undefined,
    {
      runtime: sourceRuntime,
      backups: new DevelopmentSourceBackupService(db, async () => true),
    },
  );

  return {
    sourceRuntime,
    service,
    actor,
    workspace,
    mockSandbox,
    sandboxForProject,
    projectPublicId,
    testProjectId,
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
        expect(result).toEqual({
          workspace: { status: "cold" },
          development_process: { status: "not_running" },
          semantic_process: { status: "not_running" },
          compute: { status: "cold" },
          source: { status: "cold" },
          command: { status: "idle" },
          observed_at: 123,
        });
      if (operation === "logs")
        expect(result).toEqual({
          stdout: "",
          stderr: "",
          truncated: false,
          status: "not_running",
        });
      expect(workspace.ensure).not.toHaveBeenCalled();
      expect(workspace.prepare).not.toHaveBeenCalled();
    },
  );

  it("propagates a logs observation failure without source hydration or mutation admission", async () => {
    const {
      service,
      actor,
      projectPublicId,
      mockSandbox,
      workspace,
      coordinator,
    } = await createTestServices();
    const cause = new Error("native logs transport refused");
    vi.mocked(mockSandbox.roleLogs).mockRejectedValueOnce(cause);
    await expect(service.logs(actor, projectPublicId)).rejects.toMatchObject({
      code: "workspace.unavailable",
      cause,
      diagnostic: { phase: "workspace.logs" },
    });
    expect(workspace.ensure).not.toHaveBeenCalled();
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(coordinator.claim).not.toHaveBeenCalled();
  });

  it("observation operations do not acquire a lease", async () => {
    const { service, actor, projectPublicId, coordinator } =
      await createTestServices();
    await service.state(actor, projectPublicId);
    await service.logs(actor, projectPublicId);
    await service.processes(actor, projectPublicId);
    expect(coordinator.claim).not.toHaveBeenCalled();
  });

  it("leases ensure and listFiles through their workspace work", async () => {
    const { service, actor, projectPublicId, coordinator, workspace } =
      await createTestServices();
    await service.ensure(actor, projectPublicId);
    await service.listFiles(actor, projectPublicId);
    expect(coordinator.claim).toHaveBeenCalledTimes(2);
    expect(coordinator.release).toHaveBeenCalledTimes(2);
    expect(workspace.ensure).toHaveBeenCalledOnce();
    expect(workspace.prepare).toHaveBeenCalledOnce();
  });

  it("returns one busy decision for a concurrent write and admits a later explicit submission", async () => {
    const { service, actor, projectPublicId, mockSandbox, coordinator } =
      await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(mockSandbox.writeSource).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
    });
    const first = service.writeFile(
      actor,
      projectPublicId,
      "first",
      new Uint8Array(),
    );
    await entered.promise;
    await expect(
      service.writeFile(actor, projectPublicId, "second", new Uint8Array()),
    ).rejects.toMatchObject({ code: "workspace.mutation_busy" });
    expect(coordinator.claim).toHaveBeenCalledTimes(2);
    expect(mockSandbox.writeSource).toHaveBeenCalledTimes(1);
    finish.resolve();
    await first;
    await service.writeFile(actor, projectPublicId, "second", new Uint8Array());
    expect(mockSandbox.writeSource).toHaveBeenCalledTimes(2);
  });

  it("keeps checkpoint and exec from overlapping", async () => {
    const {
      service,
      actor,
      projectPublicId,
      sourceRuntime,
      mockSandbox,
      coordinator,
    } = await createTestServices();
    const entered = deferred();
    const finish = deferred();
    vi.mocked(sourceRuntime.captureSource).mockImplementationOnce(async () => {
      entered.resolve();
      await finish.promise;
      return {
        record: {
          id: crypto.randomUUID(),
          dir: "/workspace/project" as const,
          size: 10,
          sha256: "c".repeat(64),
          format: "tar+zstd/1" as const,
        },
        commit_sha: "a".repeat(40),
      };
    });
    const checkpoint = service.checkpoint(actor, projectPublicId);
    await entered.promise;
    await expect(
      service.exec(actor, projectPublicId, ["echo", "hello"]),
    ).rejects.toMatchObject({ code: "workspace.mutation_busy" });
    expect(coordinator.claim).toHaveBeenCalledTimes(2);
    expect(mockSandbox.startCommand).not.toHaveBeenCalled();
    finish.resolve();
    await checkpoint;
    await service.exec(actor, projectPublicId, ["echo", "hello"]);
    expect(mockSandbox.startCommand).toHaveBeenCalled();
  });

  it("releases admission after a classified hydration failure", async () => {
    const { service, actor, projectPublicId, workspace, coordinator } =
      await createTestServices();
    vi.mocked(workspace.prepare).mockRejectedValueOnce(
      new VibeEasyError("workspace.unavailable", {
        cause: new Error("hydration failed"),
      }),
    );
    await expect(
      service.readFile(actor, projectPublicId, "first"),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(coordinator.release).toHaveBeenCalledTimes(1);
    await service.writeFile(actor, projectPublicId, "second", new Uint8Array());
    expect(coordinator.claim).toHaveBeenCalledTimes(2);
  });

  it("allows different projects to operate independently", async () => {
    const coordinator = admissionBinding();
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
        source_hydrate_ms: 0,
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
    expect(second.mockSandbox.readSource).toHaveBeenCalled();
    finish.resolve();
    await read;
  });

  it.each(["readFile", "writeFile", "exec", "checkpoint"] as const)(
    "%s prepares internal source before use",
    async (operation) => {
      const { service, actor, workspace, projectPublicId, mockSandbox } =
        await createTestServices();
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
            template: {
              versionId: APP_VERSION_ID,
              sourceRef: APP_SOURCE_REF,
              bootstrapAllowed: true,
              continuityBootstrapAllowed: false,
            },
            branch: "vibeeasy/dev",
          }),
          "test checkpoint",
          expect.anything(),
          undefined,
          expect.any(Function),
        );
      } else {
        expect(workspace.prepare).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            template: {
              versionId: APP_VERSION_ID,
              sourceRef: APP_SOURCE_REF,
              bootstrapAllowed: true,
              continuityBootstrapAllowed: false,
            },
            branch: "vibeeasy/dev",
          }),
          expect.anything(),
        );
        const options = vi.mocked(workspace.prepare).mock.calls[0]?.[2];
        if (operation === "exec") {
          expect(options?.dependencies).toBe(true);
        } else {
          expect(options?.dependencies).toBeUndefined();
          expect(options?.restoreDevelopmentDb).toBeUndefined();
        }
      }
      if (operation === "readFile")
        expect(mockSandbox.readSource).toHaveBeenCalled();
      if (operation === "writeFile")
        expect(mockSandbox.writeSource).toHaveBeenCalled();
      if (operation === "exec")
        expect(mockSandbox.startCommand).toHaveBeenCalled();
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
      command_status: "timed_out",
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
    const input = vi.mocked(mockSandbox.startCommand).mock.calls[0]?.[0] as
      | { argv: string[]; maxOutputBytes: number; deadlineMs: number }
      | undefined;
    expect(input).toMatchObject({ argv: ["echo", "hello"], maxOutputBytes: 7 });
    expect((input?.deadlineMs ?? 0) - Date.now()).toBeLessThanOrEqual(1500);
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
    expect(result).not.toHaveProperty("preview_url");
    expect(JSON.stringify(result)).not.toContain("sandbox.vibeeasy.dev");
    expect(result).not.toHaveProperty("sandbox_url");
    expect(result.workspace).toEqual({
      status: "ready",
    });
    // ensure calls workspace.ensure() which handles hydration internally
    expect(workspace.prepare).not.toHaveBeenCalled();
    expect(workspace.ensure).toHaveBeenCalled();
  });

  it("prepares the immutable template when repository metadata is absent", async () => {
    const {
      service,
      actor,
      projectPublicId,
      mockSandbox,
      workspace,
      coordinator,
    } = await createTestServices({});
    await service.readFile(actor, projectPublicId, "src/index.ts");
    expect(workspace.prepare).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        template: expect.objectContaining({
          versionId: APP_VERSION_ID,
        }),
      }),
      expect.anything(),
    );
    expect(mockSandbox.readSource).toHaveBeenCalled();
    expect(coordinator.claim).toHaveBeenCalled();
  });

  it("refreshes checkpoint truth after a fresh admission", async () => {
    const { service, actor, projectPublicId, workspace } =
      await createTestServices();
    await service.checkpoint(actor, projectPublicId);
    await service.ensure(actor, projectPublicId);
    expect(workspace.ensure).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        template: expect.objectContaining({ bootstrapAllowed: false }),
      }),
      expect.anything(),
    );
  });

  it("hydrates without provider repository identity", async () => {
    const { service, actor, projectPublicId, mockSandbox, workspace } =
      await createTestServices();
    await service.readFile(actor, projectPublicId, "src/index.ts");
    expect(workspace.prepare).toHaveBeenCalled();
    expect(mockSandbox.readSource).toHaveBeenCalled();
  });
  it("rejects source-less checkpoints in PostgreSQL and fails closed on incomplete history", async () => {
    const { service, actor, projectPublicId, testProjectId, workspace } =
      await createTestServices();
    const [snapshot] = await db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.projectId, testProjectId));
    if (!snapshot) throw Error("fixture snapshot missing");
    const id = newUuidV7();
    await expect(
      db.execute(sql`
      INSERT INTO development_checkpoints (id, project_id, snapshot_id, sequence, status, ready_at)
      VALUES (${id}, ${testProjectId}, ${snapshot.id}, 1, 'ready', now())
    `),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.developmentCheckpoints).values({
        id,
        projectId: testProjectId,
        snapshotId: snapshot.id,
        sourceBackupId: newUuidV7(),
        sequence: 1,
        status: "ready",
        readyAt: new Date(),
      }),
    ).rejects.toThrow();
    await db
      .update(schema.projects)
      .set({ developmentCheckpointSequence: 1 })
      .where(eq(schema.projects.id, testProjectId));
    await expect(
      service.readFile(actor, projectPublicId, "src/index.ts"),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(workspace.prepare).not.toHaveBeenCalled();
  });
});
