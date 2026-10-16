import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { Miniflare } from "miniflare";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
  vi,
} from "vitest";
import { createDatabaseScope } from "../../src/database-scope.js";
import { DeploymentIntentService } from "../../src/deployments/intent.js";
import { DevelopmentDbSnapshotService } from "../../src/development-db-snapshots/service.js";
import type { SnapshotObject } from "../../src/development-db-snapshots/types.js";
import type { SourceBackupReceipt } from "../../src/development-source-backups/record.js";
import {
  DevelopmentSourceBackupService,
  sourceBackupRecord,
} from "../../src/development-source-backups/service.js";
import { projectPrivateError, VibeEasyError } from "../../src/errors.js";
import {
  AdmittedIdeOperations,
  type WorkspaceMutationAdmission,
} from "../../src/ide/admitted-operations.js";
import { AutomaticDevelopmentCheckpointService } from "../../src/ide/automatic-checkpoint.js";
import { DevelopmentCheckpointService } from "../../src/ide/development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../../src/ide/development-db-restore.js";
import { IdleRetirementService } from "../../src/ide/idle-retirement.js";
import type { IOperationDeadline } from "../../src/ide/operation-deadline.js";
import type { WorkspaceSource } from "../../src/ide/runtime.js";
import { WorkspaceSourceService } from "../../src/ide/workspace-source.js";
import { SandboxDevelopmentDbImporter } from "../../src/sandbox/development-db-import.js";
import {
  WorkflowControl,
  type WorkflowOperation,
} from "../../src/workflows/control.js";

describe("DirectoryBackup checkpoint persistence boundary", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;
  const projectId = newUuidV7(),
    workspaceId = newUuidV7(),
    snapshotId = newUuidV7();
  const manualUserId = `checkpoint-${newUuidV7()}`;
  const projectPublicId = "prj_01m39z16jyecrtbqaa3803s7gj",
    sha = "a".repeat(40);
  const record = {
    id: crypto.randomUUID(),
    dir: "/workspace/project" as const,
    size: 10,
    sha256: "c".repeat(64),
    format: "tar+zstd/1" as const,
  };
  const snapshots = {
    create: vi.fn(async () => ({ id: snapshotId })),
    verify: vi.fn(async () => {}),
  };
  const runtime = {
    checkpointContinuityPosition: vi.fn(async () => ({
      generation: crypto.randomUUID(),
      activity: 1,
    })),
    coverCheckpointContinuity: vi.fn(async () => true),
    prepareLocalCheckpoint: vi.fn(
      async (
        _project: string,
        _source: WorkspaceSource,
        _message?: string,
        _deadline?: IOperationDeadline,
        _recoverSource?: () => Promise<WorkspaceSource>,
      ) => ({
        commitSha: sha,
        wasRunning: true,
        databaseUsed: true,
      }),
    ),
    resumeAfterCheckpoint: vi.fn(async () => {}),
    captureSource: vi.fn(async (_project: string, _operation: string) => ({
      record: { ...record, id: crypto.randomUUID() },
      commit_sha: sha,
    })),
    inspectSourceCapture: vi.fn(
      async (_project: string, _operation: string) =>
        null as SourceBackupReceipt | null,
    ),
    verifySource: vi.fn(async () => {}),
    restoreSource: vi.fn(async () => {}),
  };
  const verifyObject = vi.fn(async () => true);
  let backups: DevelopmentSourceBackupService;
  let ledger: DevelopmentCheckpointLedger;
  const recordFinalizedCheckpoint = vi.fn();
  const coordinator: WorkspaceMutationAdmission = {
    withWorkspaceMutation: async (_id, action) =>
      action({
        recordFinalizedCheckpoint,
        current: async () => 0,
        advance: async () => 1,
        effect: async (
          _kind: unknown,
          run: () => Promise<unknown>,
          inspect?: () => Promise<{ value: unknown } | null>,
        ) => {
          try {
            return await run();
          } catch (error) {
            const committed = await inspect?.();
            if (committed) return committed.value;
            throw error;
          }
        },
      } as never),
  };
  let service: AdmittedIdeOperations;
  let reusable: DevelopmentCheckpointService;
  beforeAll(() => {
    backups = new DevelopmentSourceBackupService(db, verifyObject);
    ledger = new DevelopmentCheckpointLedger(db);
    service = new AdmittedIdeOperations(
      db,
      {
        getAuthorizedProject: async () => ({
          id: projectId,
          publicId: projectPublicId,
          workspaceId,
        }),
        touchActivity: async () => {},
      } as never,
      runtime as never,
      coordinator,
      undefined,
      undefined,
      undefined,
      undefined,
      snapshots,
      ledger,
      { runtime, backups },
    );
    reusable = new DevelopmentCheckpointService(
      runtime,
      coordinator,
      ledger,
      new WorkspaceSourceService(db),
      snapshots,
      { runtime, backups },
    );
  });
  const replay = (intentId: string) =>
    reusable.checkpoint({ projectId, intentId, reason: "automatic" });
  const checkpoint = () =>
    service.checkpoint({ userId: manualUserId } as never, projectPublicId);
  const current = async () =>
    (
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
    )[0]?.currentDevelopmentCheckpointId;
  const rows = () =>
    db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
  async function recordedCheckpoint() {
    const backup = await backups.register(projectId, newUuidV7(), sha, record);
    await db
      .update(schema.projects)
      .set({ developmentCheckpointSequence: 1 })
      .where(eq(schema.projects.id, projectId));
    const [row] = await db
      .insert(schema.developmentCheckpoints)
      .values({
        id: newUuidV7(),
        projectId,
        sourceBackupId: backup.id,
        snapshotId,
        sequence: 1,
      })
      .returning();
    if (!row) throw new Error("fixture checkpoint missing");
    return row;
  }
  async function snapshot(id = snapshotId, digest = "b") {
    await db.insert(schema.developmentDbSnapshots).values({
      id,
      projectId,
      objectKey: `development-db/v1/${projectId}/${digest.repeat(64)}.sql`,
      sha256: digest.repeat(64),
      sizeBytes: 10,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
  }
  beforeEach(async () => {
    await db.insert(schema.user).values({
      id: manualUserId,
      name: "Checkpoint",
      email: `${manualUserId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Checkpoint test",
      slug: `checkpoint-${workspaceId}`,
    });
    await db.insert(schema.projects).values({
      databaseEnabled: true,
      id: projectId,
      workspaceId,
      name: "Checkpoint",
      slug: "checkpoint",
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId,
      userId: manualUserId,
      role: "owner",
    });
    await snapshot();
  });
  afterAll(async () => {
    await dbHandle.close();
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, manualUserId));
  });

  const deployments = () =>
    db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.projectId, projectId));
  const desired = async () =>
    (
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
    )[0]?.desiredDeploymentId;
  const releaseService = (
    handoff?: (projectId: string, checkpointId: string) => Promise<boolean>,
  ) =>
    new DevelopmentCheckpointService(
      runtime,
      coordinator,
      ledger,
      new WorkspaceSourceService(db),
      snapshots,
      { runtime, backups },
      undefined,
      handoff,
    );

  it("rejects a captured manual source after membership revocation before metadata publication", async () => {
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    runtime.captureSource.mockImplementationOnce(async () => {
      entered.resolve();
      await release.promise;
      return {
        record: { ...record, id: crypto.randomUUID() },
        commit_sha: sha,
      };
    });
    const intentId = newUuidV7();
    const pending = reusable.checkpoint({
      projectId,
      intentId,
      reason: "manual",
      userId: manualUserId,
    });
    void pending.catch(() => {});
    try {
      await entered.promise;
      await db
        .delete(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, manualUserId));
      release.resolve();
      await expect(pending).rejects.toMatchObject({
        code: "workspace.not_found",
      });
      expect(await backups.get(projectId, intentId)).toBeNull();
      expect(await rows()).toHaveLength(0);
      expect(await current()).toBeNull();
      expect(await deployments()).toHaveLength(0);
    } finally {
      release.resolve();
      await Promise.allSettled([pending]);
    }
  });

  it.each([false, true])(
    "resolves current recovery source under checkpoint admission (DB=$databaseUsed)",
    async (databaseUsed) => {
      runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
        commitSha: sha,
        wasRunning: false,
        databaseUsed,
      });
      await checkpoint();
      const before = await current();
      const saved = (await rows()).find((row) => row.id === before);
      if (!saved?.sourceBackupId) throw Error("saved source missing");
      const backup = await backups.get(projectId, saved.sourceBackupId);
      if (!backup) throw Error("saved backup missing");
      runtime.prepareLocalCheckpoint.mockImplementationOnce(
        async (_id, source, _message, _deadline, recover) => {
          expect(source.checkpoint).toBeUndefined();
          if (!recover) throw Error("recovery capability missing");
          expect(await recover()).toMatchObject({
            checkpoint: { commitSha: sha, record: sourceBackupRecord(backup) },
            template: { bootstrapAllowed: false },
          });
          return { commitSha: sha, wasRunning: false, databaseUsed };
        },
      );
      await expect(checkpoint()).resolves.toMatchObject({ commit_sha: sha });
      expect(await current()).not.toBe(before);
      expect(
        (await rows()).find((row) => row.id === before)?.snapshotId !== null,
      ).toBe(databaseUsed);
    },
  );

  it("cold checkpoint never bootstraps over incomplete durable history", async () => {
    await checkpoint();
    await db
      .update(schema.projects)
      .set({ currentDevelopmentCheckpointId: null })
      .where(eq(schema.projects.id, projectId));
    runtime.prepareLocalCheckpoint.mockImplementationOnce(
      async (_id, _source, _message, _deadline, recover) => {
        if (!recover) throw Error("recovery capability missing");
        await recover();
        throw Error("corrupt recovery must reject");
      },
    );
    runtime.captureSource.mockClear();
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(await rows()).toHaveLength(1);
  });

  it.each([
    { enabled: false, reason: "manual" as const },
    { enabled: true, reason: "manual" as const },
    { enabled: false, reason: "automatic" as const },
    { enabled: true, reason: "automatic" as const },
  ])(
    "finalizes source-only $reason with no snapshot (capability=$enabled)",
    async ({ enabled, reason }) => {
      await db
        .update(schema.projects)
        .set({ databaseEnabled: enabled })
        .where(eq(schema.projects.id, projectId));
      await db
        .delete(schema.developmentDbSnapshots)
        .where(eq(schema.developmentDbSnapshots.projectId, projectId));
      runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
        commitSha: sha,
        wasRunning: true,
        databaseUsed: false,
      });
      const intentId = newUuidV7();
      const retire = vi.fn(async () => {
        expect((await rows())[0]).toMatchObject({
          status: "ready",
          snapshotId: null,
        });
        expect(await current()).toBe((await rows())[0]?.id);
        return true;
      });
      // Source-only capture does not even need a snapshot capability.
      const sourceOnly = new DevelopmentCheckpointService(
        runtime,
        coordinator,
        ledger,
        new WorkspaceSourceService(db),
        undefined,
        { runtime, backups },
      );
      const result = await sourceOnly.checkpoint({
        projectId,
        intentId,
        reason,
        retireAfterVerified: reason === "automatic" ? retire : undefined,
      });
      expect(result.commit_sha).toBe(sha);
      const [saved] = await rows();
      expect(saved).toMatchObject({
        snapshotId: null,
        sourceBackupId: intentId,
        status: "ready",
      });
      expect(
        await db
          .select()
          .from(schema.developmentDbSnapshots)
          .where(eq(schema.developmentDbSnapshots.projectId, projectId)),
      ).toEqual([]);
      expect(snapshots.create).not.toHaveBeenCalled();
      expect(snapshots.verify).not.toHaveBeenCalled();
      expect(runtime.resumeAfterCheckpoint).toHaveBeenCalledTimes(
        reason === "manual" ? 1 : 0,
      );
      expect(retire).toHaveBeenCalledTimes(reason === "automatic" ? 1 : 0);
      expect(await deployments()).toHaveLength(reason === "manual" ? 1 : 0);
      const stageForImport = vi.fn();
      const importVerifiedSql = vi.fn();
      await new DevelopmentDbRestoreService(
        ledger,
        { verify: snapshots.verify, stageForImport },
        { importVerifiedSql },
      ).restore(projectId, sha);
      expect(stageForImport).not.toHaveBeenCalled();
      expect(importVerifiedSql).not.toHaveBeenCalled();
      expect(snapshots.verify).not.toHaveBeenCalled();
      await expect(
        sourceOnly.checkpoint({ projectId, intentId, reason }),
      ).resolves.toEqual(result);
      expect(runtime.captureSource).toHaveBeenCalledOnce();
      expect(await rows()).toHaveLength(1);
    },
  );

  it.each(["stage", "finalize"] as const)(
    "reconciles lost source-only %s without replay or fake DB",
    async (phase) => {
      runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
        commitSha: sha,
        wasRunning: true,
        databaseUsed: false,
      });
      const original = ledger[phase].bind(ledger);
      const lost = vi
        .spyOn(ledger, phase)
        .mockImplementationOnce(async (...args: unknown[]) => {
          const value = await Reflect.apply(original, ledger, args);
          expect(value.snapshotId).toBeNull();
          throw new Error("source-only committed response lost");
        });
      await expect(replay(newUuidV7())).resolves.toMatchObject({
        commit_sha: sha,
      });
      expect(lost).toHaveBeenCalledOnce();
      expect((await rows())[0]).toMatchObject({
        status: "ready",
        snapshotId: null,
      });
      expect(snapshots.create).not.toHaveBeenCalled();
      expect(snapshots.verify).not.toHaveBeenCalled();
    },
  );

  it("never downgrades a recorded DB pair when replay reports source-only", async () => {
    const intentId = newUuidV7();
    vi.spyOn(ledger, "finalize").mockRejectedValueOnce(
      new Error("before commit"),
    );
    await expect(replay(intentId)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
      commitSha: sha,
      wasRunning: true,
      databaseUsed: false,
    });
    await expect(replay(intentId)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect((await rows())[0]?.snapshotId).toBe(snapshotId);
    expect(await current()).toBeNull();
    expect(snapshots.create).toHaveBeenCalledOnce();
  });

  it("fails a missing historical snapshot verification instead of treating it as source-only", async () => {
    const saved = await recordedCheckpoint();
    await ledger.finalize(projectId, saved.id);
    const verify = vi.fn(async () => {
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("snapshot object missing"),
      });
    });
    const stageForImport = vi.fn();
    const importVerifiedSql = vi.fn();
    await expect(
      new DevelopmentDbRestoreService(
        ledger,
        { verify, stageForImport },
        { importVerifiedSql },
      ).restore(projectId, sha),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(verify).toHaveBeenCalledWith(projectId, snapshotId, undefined);
    expect(stageForImport).not.toHaveBeenCalled();
    expect(importVerifiedSql).not.toHaveBeenCalled();
    expect(await current()).toBe(saved.id);
  });

  it("atomically declares manual release and delivers only after commit; ready replay converges", async () => {
    const intentId = newUuidV7();
    const start = vi.fn(async ({ operationId }: { operationId: string }) => {
      const [deployment] = await deployments();
      expect(deployment?.id).toBe(operationId);
      expect(await desired()).toBe(operationId);
      expect((await rows())[0]?.status).toBe("ready");
      expect(await current()).toBe(deployment?.sourceCheckpointId);
      return {
        instanceId: `deployment-${operationId}`,
        disposition: "created" as const,
      };
    });
    const intents = new DeploymentIntentService(db, { start });
    const release = releaseService((id, checkpointId) =>
      intents.handoff(id, checkpointId),
    );
    const result = await release.checkpoint({
      projectId,
      intentId,
      reason: "manual",
    });
    expect(result.deployment).toMatchObject({
      status: "queued",
      handoff: "accepted",
    });
    expect(
      await release.checkpoint({ projectId, intentId, reason: "manual" }),
    ).toEqual(result);
    expect(start).toHaveBeenCalledOnce();
    expect(await deployments()).toHaveLength(1);
    expect(runtime.captureSource).toHaveBeenCalledOnce();
  });

  it("reconciles a lost actual workerd Workflow create after PostgreSQL intent commit", async () => {
    const worker = new Miniflare({
      workers: [
        {
          config: {
            name: "checkpoint-release-proof",
            compatibilityDate: "2026-09-21",
            exports: {
              WorkflowProof: {
                type: "workflow",
                name: "checkpoint-release-proof",
              },
            },
            manifest: {
              mainModule: "index.js",
              modules: {
                "index.js": {
                  type: "esm",
                  contents: readFileSync(
                    new URL(
                      "../runtime/workflow-proof-worker.js",
                      import.meta.url,
                    ),
                    "utf8",
                  ),
                },
              },
            },
            env: {
              RELEASE_PROOF: {
                type: "workflow",
                name: "checkpoint-release-proof",
                worker: "checkpoint-release-proof",
                exportName: "WorkflowProof",
              },
            },
          },
        },
      ],
    });
    let instance: WorkflowInstance | undefined;
    let operationId: string | undefined;
    let creates = 0;
    try {
      const { RELEASE_PROOF: binding } = await worker.getBindings<{
        RELEASE_PROOF: Workflow<WorkflowOperation>;
      }>("checkpoint-release-proof");
      const control = new WorkflowControl(
        {
          create: async (options) => {
            creates++;
            const [release] = await deployments();
            expect(release?.id).toBe(options?.params?.operationId);
            expect(await desired()).toBe(release?.id);
            expect((await rows())[0]?.status).toBe("ready");
            operationId = release?.id;
            instance = await binding.create(options);
            throw new Error("controlled_real_create_response_loss");
          },
          get: (id) => binding.get(id),
        },
        "deployment",
      );
      const intents = new DeploymentIntentService(db, control);
      const release = releaseService((id, checkpointId) =>
        intents.handoff(id, checkpointId),
      );
      const intentId = newUuidV7();
      const result = await release.checkpoint({
        projectId,
        intentId,
        reason: "manual",
      });
      expect(result.deployment).toMatchObject({
        status: "queued",
        handoff: "accepted",
      });
      expect((await deployments())[0]?.workflowStartedAt).toBeInstanceOf(Date);
      expect(
        await release.checkpoint({ projectId, intentId, reason: "manual" }),
      ).toEqual(result);
      expect(creates).toBe(1);
      expect(instance?.id).toBe(`deployment-${operationId}`);
      if (operationId) await control.terminate(operationId);
    } finally {
      try {
        await instance?.delete();
      } finally {
        await worker.dispose();
      }
    }
  });

  it("does not promote automatic checkpoint replay to production", async () => {
    const intentId = newUuidV7();
    await replay(intentId);
    expect(await deployments()).toHaveLength(0);
    await expect(
      releaseService().checkpoint({ projectId, intentId, reason: "manual" }),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(await deployments()).toHaveLength(0);
    expect(await desired()).toBeNull();
  });

  it("supersedes queued releases, preserves active production and never rewinds on old ready replay", async () => {
    const release = releaseService();
    const a = newUuidV7();
    const first = await release.checkpoint({
      projectId,
      intentId: a,
      reason: "manual",
    });
    const [older] = await deployments();
    if (!older) throw new Error("missing release");
    await db
      .update(schema.projects)
      .set({ activeDeploymentId: older.id })
      .where(eq(schema.projects.id, projectId));
    const second = await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    expect(second.deployment?.deployment_id).not.toBe(
      first.deployment?.deployment_id,
    );
    expect(
      (await deployments()).find((row) => row.id === older.id)?.status,
    ).toBe("superseded");
    const latest = await desired();
    expect(
      (await release.checkpoint({ projectId, intentId: a, reason: "manual" }))
        .deployment?.status,
    ).toBe("superseded");
    expect(await desired()).toBe(latest);
    expect(
      (
        await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
      )[0]?.activeDeploymentId,
    ).toBe(older.id);
  });

  it("preserves running release state when a newer checkpoint becomes desired", async () => {
    const release = releaseService();
    const result = await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    const [older] = await deployments();
    if (!older || !result.deployment) throw new Error("missing release");
    await db
      .update(schema.deployments)
      .set({ status: "building", startedAt: new Date() })
      .where(eq(schema.deployments.id, older.id));
    await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    expect(
      (await deployments()).find((row) => row.id === older.id)?.status,
    ).toBe("building");
    expect(await desired()).not.toBe(older.id);
  });

  it("retains durable success on Workflow outage, then reconciles the same pending release on replay", async () => {
    const intentId = newUuidV7();
    const start = vi
      .fn()
      .mockRejectedValueOnce(new Error("workflow unavailable"))
      .mockResolvedValue({ disposition: "existing" });
    const intents = new DeploymentIntentService(db, { start });
    const release = releaseService((id, checkpointId) =>
      intents.handoff(id, checkpointId),
    );
    const first = await release.checkpoint({
      projectId,
      intentId,
      reason: "manual",
    });
    expect(first.deployment).toMatchObject({
      status: "queued",
      handoff: "pending",
    });
    expect(await current()).toBeTruthy();
    const again = await release.checkpoint({
      projectId,
      intentId,
      reason: "manual",
    });
    expect(again.deployment?.deployment_id).toBe(
      first.deployment?.deployment_id,
    );
    expect(again.deployment?.handoff).toBe("accepted");
    expect(start.mock.calls[0]).toEqual(start.mock.calls[1]);
    expect(await deployments()).toHaveLength(1);
  });

  it("does not start an older queued release superseded before delivery", async () => {
    const release = releaseService();
    await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    const [older] = await deployments();
    if (!older?.sourceCheckpointId)
      throw new Error("missing release checkpoint");
    await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    const start = vi.fn();
    await new DeploymentIntentService(db, { start }).handoff(
      projectId,
      older.sourceCheckpointId,
    );
    expect(start).not.toHaveBeenCalled();
  });

  it("records start evidence when supersession races an already-admitted Workflow create", async () => {
    const release = releaseService();
    await release.checkpoint({
      projectId,
      intentId: newUuidV7(),
      reason: "manual",
    });
    const [older] = await deployments();
    if (!older?.sourceCheckpointId)
      throw new Error("missing release checkpoint");
    const start = vi.fn(async () => {
      await release.checkpoint({
        projectId,
        intentId: newUuidV7(),
        reason: "manual",
      });
      return { disposition: "created" as const, instanceId: "private" };
    });
    await new DeploymentIntentService(db, { start }).handoff(
      projectId,
      older.sourceCheckpointId,
    );
    expect(
      (await deployments()).find((row) => row.id === older.id),
    ).toMatchObject({
      status: "superseded",
      workflowStartedAt: expect.any(Date),
    });
    expect(await desired()).not.toBe(older.id);
  });

  it("enforces unique checkpoint release and same-Project desired references in PostgreSQL", async () => {
    await checkpoint();
    const [release] = await deployments();
    if (!release) throw new Error("missing release");
    await expect(
      db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId,
        sourceCheckpointId: release.sourceCheckpointId,
      }),
    ).rejects.toThrow();
    const otherProject = newUuidV7();
    await db.insert(schema.projects).values({
      databaseEnabled: true,
      id: otherProject,
      workspaceId,
      name: "Other",
      slug: "other",
    });
    await expect(
      db
        .update(schema.projects)
        .set({ desiredDeploymentId: release.id })
        .where(eq(schema.projects.id, otherProject)),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: otherProject,
        sourceCheckpointId: release.sourceCheckpointId,
      }),
    ).rejects.toThrow();
  });

  it("rolls back ready checkpoint and desired truth when deployment insertion fails in PostgreSQL", async () => {
    const backup = await backups.register(projectId, newUuidV7(), sha, {
      ...record,
      id: crypto.randomUUID(),
    });
    const staged = await ledger.stage(
      projectId,
      backup.id,
      snapshotId,
      "manual",
    );
    const role = `release_${newUuidV7().replaceAll("-", "")}`;
    const restrictedHandle = await createConnectedDatabase(
      inject("databaseUrl"),
    );
    const restricted = restrictedHandle.db;
    await db.execute(sql.raw(`CREATE ROLE ${role}`));
    try {
      await db.execute(sql.raw(`GRANT USAGE ON SCHEMA public TO ${role}`));
      await db.execute(
        sql.raw(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${role}`),
      );
      await db.execute(
        sql.raw(
          `GRANT UPDATE ON projects, development_checkpoints, deployments TO ${role}`,
        ),
      );
      await restricted.execute(sql.raw(`SET ROLE ${role}`));
      await expect(
        new DevelopmentCheckpointLedger(restricted).finalize(
          projectId,
          staged.id,
        ),
      ).rejects.toThrow();
      expect((await rows())[0]?.status).toBe("staged");
      expect(await current()).toBeNull();
      expect(await desired()).toBeNull();
      expect(await deployments()).toHaveLength(0);
    } finally {
      await restrictedHandle.close();
      await db.execute(sql.raw(`DROP OWNED BY ${role}`));
      await db.execute(sql.raw(`DROP ROLE ${role}`));
    }
  });

  it("serializes concurrent finalization/replay using independent PostgreSQL connections", async () => {
    const firstBackup = await backups.register(projectId, newUuidV7(), sha, {
      ...record,
      id: crypto.randomUUID(),
    });
    const a = await ledger.stage(
      projectId,
      firstBackup.id,
      snapshotId,
      "manual",
    );
    const secondDbHandle = await createConnectedDatabase(inject("databaseUrl"));
    const secondDb = secondDbHandle.db;
    try {
      const secondLedger = new DevelopmentCheckpointLedger(secondDb);
      await Promise.all([
        ledger.finalize(projectId, a.id),
        secondLedger.finalize(projectId, a.id),
      ]);
      expect(await deployments()).toHaveLength(1);
      const secondBackup = await backups.register(projectId, newUuidV7(), sha, {
        ...record,
        id: crypto.randomUUID(),
      });
      const b = await secondLedger.stage(
        projectId,
        secondBackup.id,
        snapshotId,
        "manual",
      );
      const results = await Promise.allSettled([
        ledger.finalize(projectId, a.id),
        secondLedger.finalize(projectId, b.id),
      ]);
      expect(results[1]?.status).toBe("fulfilled");
      const releases = await deployments();
      expect(releases).toHaveLength(2);
      const latest = releases.find((row) => row.sourceCheckpointId === b.id);
      expect(await desired()).toBe(latest?.id);
      expect(
        releases.find((row) => row.sourceCheckpointId === a.id)?.status,
      ).toBe("superseded");
      expect(await current()).toBe(b.id);
      expect(await ledger.inspectFinalized(projectId, a.id)).toBeTruthy();
    } finally {
      await secondDbHandle.close();
    }
  });

  const automatic = () =>
    new AutomaticDevelopmentCheckpointService(
      createDatabaseScope({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      }),
      coordinator,
      (admitted) =>
        new DevelopmentCheckpointService(
          runtime,
          admitted,
          new DevelopmentCheckpointLedger(db),
          new WorkspaceSourceService(db),
          snapshots,
          {
            runtime,
            backups: new DevelopmentSourceBackupService(db, verifyObject),
          },
        ),
      async () => true,
    );

  it("closes the automatic checkpoint SQL client during a held runtime response", async () => {
    const clients: Array<{ _ending: boolean }> = [];
    let live = 0;
    const withDatabase = createDatabaseScope(inject("databaseUrl"));
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const service = new AutomaticDevelopmentCheckpointService(
      (action) =>
        withDatabase(async (connected) => {
          clients.push(connected.$client as unknown as { _ending: boolean });
          live++;
          try {
            return await action(connected);
          } finally {
            live--;
          }
        }),
      coordinator,
      () =>
        ({
          checkpoint: async () => {
            expect(live).toBe(0);
            expect(clients).toHaveLength(1);
            expect(clients[0]?._ending).toBe(true);
            entered.resolve();
            await release.promise;
          },
        }) as unknown as DevelopmentCheckpointService,
      async () => false,
    );
    const pending = service.checkpoint(projectId, newUuidV7());
    void pending.catch(() => {});
    try {
      await entered.promise;
      release.resolve();
      await expect(pending).resolves.toEqual({
        outcome: "checkpointed",
        backgroundActive: false,
      });
    } finally {
      release.resolve();
      await Promise.allSettled([pending]);
    }
  });

  it("automatic system caller finalizes one current pair and reconciles a lost response with the same intent", async () => {
    const intent = newUuidV7();
    expect(await automatic().checkpoint(projectId, intent)).toEqual({
      outcome: "checkpointed",
      backgroundActive: true,
    });
    const pointer = await current();
    runtime.prepareLocalCheckpoint.mockClear();
    runtime.captureSource.mockClear();
    snapshots.create.mockClear();
    expect(await automatic().checkpoint(projectId, intent)).toEqual({
      outcome: "checkpointed",
      backgroundActive: true,
    });
    expect(await current()).toBe(pointer);
    expect(await rows()).toHaveLength(1);
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "runs verified retirement before controlled restart (retired=%s)",
    async (retired) => {
      const retire = vi.fn(async () => {
        const pointer = await current();
        const history = await rows();
        expect(history).toHaveLength(1);
        expect(history[0]?.id).toBe(pointer);
        expect(history[0]?.status).toBe("ready");
        expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
        return retired;
      });
      await reusable.checkpoint({
        projectId,
        intentId: newUuidV7(),
        reason: "automatic",
        retireAfterVerified: retire,
      });
      expect(retire).toHaveBeenCalledOnce();
      expect(runtime.resumeAfterCheckpoint).toHaveBeenCalledTimes(
        retired ? 0 : 1,
      );
    },
  );

  it("retains quiescence and replays a verified checkpoint after an unknown retirement result", async () => {
    const intent = newUuidV7();
    const retire = vi.fn(async () => {
      throw new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("destroy response lost"),
      });
    });
    await expect(
      reusable.checkpoint({
        projectId,
        intentId: intent,
        reason: "automatic",
        retireAfterVerified: retire,
      }),
    ).rejects.toMatchObject({
      code: "workspace.checkpoint_completion_unknown",
    });
    const pointer = await current();
    expect(pointer).not.toBeNull();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    runtime.captureSource.mockClear();
    snapshots.create.mockClear();
    await reusable.checkpoint({
      projectId,
      intentId: intent,
      reason: "automatic",
      retireAfterVerified: async () => true,
    });
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(await current()).toBe(pointer);
    expect(await rows()).toHaveLength(1);
  });

  it("an active-preview veto prevents checkpoint preparation, capture, restart and epoch durability", async () => {
    const retire = vi.fn(async () => true);
    const service = new AutomaticDevelopmentCheckpointService(
      createDatabaseScope({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      }),
      coordinator,
      (admitted) =>
        new DevelopmentCheckpointService(
          runtime,
          admitted,
          new DevelopmentCheckpointLedger(db),
          new WorkspaceSourceService(db),
          snapshots,
          {
            runtime,
            backups: new DevelopmentSourceBackupService(db, verifyObject),
          },
        ),
      async () => true,
      {
        retireVerified: retire,
        available: async () => false,
      },
    );
    expect(await service.checkpoint(projectId, newUuidV7(), true)).toEqual({
      outcome: "deferred",
    });
    expect(retire).not.toHaveBeenCalled();
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
    expect(await rows()).toHaveLength(0);
  });

  it("checkpoint failure cannot invoke the idle retirement continuation", async () => {
    snapshots.verify.mockRejectedValueOnce(new Error("snapshot unavailable"));
    const retire = vi.fn(async () => true);
    await expect(
      reusable.checkpoint({
        projectId,
        intentId: newUuidV7(),
        reason: "automatic",
        retireAfterVerified: retire,
      }),
    ).rejects.toThrow();
    expect(retire).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("clean retirement rereads Project existence after admission before any compute call", async () => {
    const retire = vi.fn(async () => "retired" as const);
    const service = new IdleRetirementService(
      createDatabaseScope({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      }),
      coordinator,
      retire,
    );
    await expect(
      service.retire(newUuidV7(), newUuidV7()),
    ).rejects.toMatchObject({
      code: "project.not_found",
    });
    expect(retire).not.toHaveBeenCalled();
  });

  it("closes the retirement SQL client before a held compute response", async () => {
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const clients: Array<{ _ending: boolean }> = [];
    const withDatabase = createDatabaseScope(inject("databaseUrl"));
    const service = new IdleRetirementService(
      (action) =>
        withDatabase(async (connected) => {
          clients.push(connected.$client as unknown as { _ending: boolean });
          return action(connected);
        }),
      coordinator,
      async () => {
        expect(clients).toHaveLength(1);
        expect(clients[0]?._ending).toBe(true);
        entered.resolve();
        await release.promise;
        return "retired";
      },
    );
    const pending = service.retire(projectId, newUuidV7());
    void pending.catch(() => {});
    try {
      await entered.promise;
      release.resolve();
      await expect(pending).resolves.toBe("retired");
    } finally {
      release.resolve();
      await Promise.allSettled([pending]);
    }
  });

  it("automatic pre-effect database failure is retryable without entering checkpoint capture", async () => {
    const failure = new Error("distinct_automatic_database_open_failure");
    const service = new AutomaticDevelopmentCheckpointService(
      async () => {
        throw failure;
      },
      coordinator,
      () => {
        throw new Error("checkpoint must not be constructed");
      },
      async () => {
        throw new Error("runtime must not be observed");
      },
    );
    expect(await service.checkpoint(projectId, newUuidV7())).toEqual({
      outcome: "retryable",
      failure,
    });
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("automatic capture failure cannot be classified as pre-effect retryable", async () => {
    const failure = new VibeEasyError("workspace.source_continuity_unknown", {
      cause: new Error("distinct_automatic_source_fence"),
    });
    runtime.prepareLocalCheckpoint.mockRejectedValueOnce(failure);
    await expect(automatic().checkpoint(projectId, newUuidV7())).rejects.toBe(
      failure,
    );
    expect(runtime.prepareLocalCheckpoint).toHaveBeenCalledOnce();
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("automatic checkpoint checks fresh Project existence before touching runtime", async () => {
    await expect(
      automatic().checkpoint(newUuidV7(), newUuidV7()),
    ).rejects.toMatchObject({ code: "project.not_found" });
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("finalizes only the verified exact source/DB pair with no GitHub calls", async () => {
    const events: string[] = [];
    runtime.prepareLocalCheckpoint.mockImplementationOnce(async () => {
      events.push("quiesce");
      return { commitSha: sha, wasRunning: true, databaseUsed: true };
    });
    runtime.captureSource.mockImplementationOnce(async () => {
      events.push("source");
      return { record, commit_sha: sha };
    });
    snapshots.create.mockImplementationOnce(async () => {
      events.push("db");
      return { id: snapshotId };
    });
    const finalize = vi
      .spyOn(ledger, "finalize")
      .mockImplementationOnce(async (...args) => {
        expect(verifyObject).toHaveBeenCalledTimes(2);
        expect(runtime.verifySource).toHaveBeenCalledOnce();
        expect(snapshots.verify).toHaveBeenCalledTimes(2);
        expect(await current()).toBeNull();
        events.push("finalize");
        return DevelopmentCheckpointLedger.prototype.finalize.apply(
          ledger,
          args,
        );
      });
    await expect(checkpoint()).resolves.toMatchObject({
      commit_sha: sha,
      branch: "vibeeasy/dev",
    });
    expect(events).toEqual(["quiesce", "source", "db", "finalize"]);
    const [row] = await rows();
    expect(row).toMatchObject({ status: "ready", snapshotId });
    expect(row?.sourceBackupId).toBeTruthy();
    expect(await current()).toBe(row?.id);
    finalize.mockRestore();
  });

  it.each(["capture", "db", "source_object", "source_changed", "db_object"])(
    "preserves previous current on %s failure",
    async (phase) => {
      await checkpoint();
      const previous = await current();
      if (phase === "capture")
        runtime.captureSource.mockRejectedValueOnce(
          new VibeEasyError("workspace.unavailable", {
            cause: new Error("test failure"),
          }),
        );
      if (phase === "db")
        snapshots.create.mockRejectedValueOnce(new Error("DB unavailable"));
      if (phase === "source_object") verifyObject.mockResolvedValueOnce(false);
      if (phase === "source_changed")
        runtime.verifySource.mockRejectedValueOnce(
          new VibeEasyError("workspace.unavailable", {
            cause: new Error("test failure"),
          }),
        );
      if (phase === "db_object")
        snapshots.verify.mockRejectedValueOnce(new Error("corrupt DB"));
      await expect(checkpoint()).rejects.toThrow();
      expect(await current()).toBe(previous);
    },
  );

  it("rejects a changed capture revision before the DB snapshot or staging", async () => {
    runtime.captureSource.mockResolvedValueOnce({
      record,
      commit_sha: "e".repeat(40),
    });
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it("reconciles completed capture with a lost RPC return without a second capture", async () => {
    runtime.captureSource.mockRejectedValueOnce(new Error("RPC lost"));
    runtime.inspectSourceCapture
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        status: "ready",
        record,
        commit_sha: sha,
      });
    await expect(checkpoint()).resolves.toMatchObject({ commit_sha: sha });
    expect(runtime.captureSource).toHaveBeenCalledOnce();
    expect(runtime.inspectSourceCapture).toHaveBeenCalledTimes(2);
    expect((await rows())[0]?.status).toBe("ready");
  });

  it("keeps an unknown capture fenced without DB export or runtime restart", async () => {
    runtime.captureSource.mockRejectedValueOnce(
      new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("test unknown"),
      }),
    );
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("settles a verified failed receipt without replay or false success", async () => {
    runtime.captureSource.mockRejectedValueOnce(
      new VibeEasyError("workspace.unavailable", {
        cause: new Error("transfer failed"),
      }),
    );
    runtime.inspectSourceCapture
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: "failed" });
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
    expect(runtime.captureSource).toHaveBeenCalledOnce();
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it.each(["stage", "finalize", "register"])(
    "inspects committed %s response loss without replay",
    async (method) => {
      const stage = ledger.stage.bind(ledger);
      const finalize = ledger.finalize.bind(ledger);
      const register = backups.register.bind(backups);
      const lost = async <T>(run: () => Promise<T>): Promise<T> => {
        await run();
        throw new Error("committed response lost");
      };
      const spy =
        method === "stage"
          ? vi
              .spyOn(ledger, "stage")
              .mockImplementationOnce((...args) => lost(() => stage(...args)))
          : method === "finalize"
            ? vi
                .spyOn(ledger, "finalize")
                .mockImplementationOnce((...args) =>
                  lost(() => finalize(...args)),
                )
            : vi
                .spyOn(backups, "register")
                .mockImplementationOnce((...args) =>
                  lost(() => register(...args)),
                );
      await expect(checkpoint()).resolves.toMatchObject({ commit_sha: sha });
      expect(spy).toHaveBeenCalledOnce();
      expect(recordFinalizedCheckpoint).toHaveBeenCalledOnce();
      expect(await current()).toBeTruthy();
    },
  );

  it("retains a staged pair after uncommitted finalization failure", async () => {
    vi.spyOn(ledger, "finalize").mockRejectedValueOnce(
      new Error("database unavailable"),
    );
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await current()).toBeNull();
    expect((await rows())[0]?.status).toBe("staged");
    expect(recordFinalizedCheckpoint).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
  });

  it("fences stale finalization and permits distinct DB-only checkpoint identities", async () => {
    const backup = await backups.register(projectId, newUuidV7(), sha, record);
    const old = await ledger.stage(projectId, backup.id, snapshotId);
    const nextSnapshot = newUuidV7();
    await snapshot(nextSnapshot, "d");
    const next = await ledger.stage(projectId, backup.id, nextSnapshot);
    await ledger.finalize(projectId, next.id);
    await expect(ledger.finalize(projectId, old.id)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await current()).toBe(next.id);
    expect(next.sourceBackupId).toBe(old.sourceBackupId);
  });

  it("rejects artifacts from another Project and a non-ready snapshot", async () => {
    await expect(
      ledger.stage(projectId, newUuidV7(), snapshotId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    await expect(
      ledger.stage(projectId, newUuidV7(), null),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    const backup = await backups.register(projectId, newUuidV7(), sha, record);
    await db
      .update(schema.developmentDbSnapshots)
      .set({ status: "staging", readyAt: null })
      .where(eq(schema.developmentDbSnapshots.id, snapshotId));
    await expect(
      ledger.stage(projectId, backup.id, snapshotId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(await current()).toBeNull();
  });

  it("does not begin staging after the absolute deadline expires", async () => {
    const now = Date.now.bind(Date);
    let elapsed = 0;
    vi.spyOn(Date, "now").mockImplementation(() => now() + elapsed);
    snapshots.create.mockImplementationOnce(async () => {
      elapsed = DEFAULT_RUNTIME_CONFIG.operations.checkpointTimeoutMs + 1_000;
      return { id: snapshotId };
    });
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await rows()).toEqual([]);
  });

  it("452-C preserves checkpoint verification and writer resume failures without advancing the pair", async () => {
    await checkpoint();
    const before = await current();
    const prior = await rows();
    runtime.verifySource.mockRejectedValueOnce(
      new Error("exact source verification EIO token=checkpoint-canary"),
    );
    runtime.resumeAfterCheckpoint.mockRejectedValueOnce(
      new Error("controlled writer restart refused"),
    );
    const error = await checkpoint().catch((error) => error);
    expect(error.code).toBe("internal.unexpected");
    expect(error.cause).toBeInstanceOf(AggregateError);
    const evidence = JSON.stringify(projectPrivateError(error).evidence);
    expect(evidence).toContain("exact source verification EIO");
    expect(evidence).toContain("controlled writer restart refused");
    expect(evidence).toContain("checkpoint.writer_resume");
    expect(evidence).not.toContain("checkpoint-canary");
    expect(await current()).toBe(before);
    expect((await rows()).filter((row) => row.status === "ready")).toEqual(
      prior,
    );
  });

  it("452-B retains an exact capture receipt when metadata persistence fails without checkpoint success or recapture", async () => {
    const intent = newUuidV7();
    runtime.inspectSourceCapture.mockResolvedValueOnce({
      status: "ready",
      record,
      commit_sha: sha,
    });
    const register = vi
      .spyOn(backups, "register")
      .mockRejectedValueOnce(
        new Error("source metadata insert connection lost"),
      );
    try {
      const error = await replay(intent).catch((error) => error);
      expect(error.code).toBe("workspace.outcome_unknown");
      expect(JSON.stringify(projectPrivateError(error).evidence)).toContain(
        "source metadata insert connection lost",
      );
      expect(await current()).toBeNull();
      expect(await rows()).toEqual([]);
      expect(runtime.captureSource).not.toHaveBeenCalled();
      expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    } finally {
      register.mockRestore();
    }
    runtime.inspectSourceCapture.mockResolvedValueOnce({
      status: "ready",
      record,
      commit_sha: sha,
    });
    await expect(replay(intent)).resolves.toMatchObject({ commit_sha: sha });
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect((await rows())[0]).toMatchObject({ status: "ready", snapshotId });
  });

  it("keeps the durable current pair when restart fails", async () => {
    runtime.resumeAfterCheckpoint.mockRejectedValueOnce(
      new Error("port not ready"),
    );
    const error = await checkpoint().catch((error) => error);
    expect(error).toMatchObject({
      code: "workspace.checkpoint_runtime_unavailable",
    });
    expect(JSON.stringify(projectPrivateError(error).evidence)).toContain(
      "port not ready",
    );
    expect((await rows())[0]?.status).toBe("ready");
    expect(await current()).toBeTruthy();
  });
  it.each(["reset", "import"])(
    "unknown DB %s preserves staged SQL and durable checkpoint",
    async (phase) => {
      const legacy = await recordedCheckpoint();
      await ledger.finalize(projectId, legacy.id);
      const cleanup = vi.fn(async () => {
        throw Error("cleanup must not run");
      });
      const commands: string[][] = [];
      const restore = new DevelopmentDbRestoreService(
        new DevelopmentCheckpointLedger(db),
        {
          verify: async () => {},
          stageForImport: async () => ({
            path: "/workspace/.vibeeasy/snapshot-transfer/018f0000-0000-7000-8000-000000000000/restore.sql",
            cleanup,
          }),
        },
        new SandboxDevelopmentDbImporter(
          () =>
            ({
              inspectRole: async () => null,
              mkdir: async () => {},
              runCommand: async ({ argv }: { argv: string[] }) => {
                commands.push(argv);
                return {
                  kind: "result",
                  exit_code: 0,
                  stdout: "",
                  stderr: "",
                  timed_out: false,
                  truncated: false,
                  execution_outcome:
                    argv.includes("execute") === (phase === "import")
                      ? "unknown"
                      : "completed",
                };
              },
            }) as never,
        ),
      );
      await expect(restore.restore(projectId, sha)).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      expect(cleanup).not.toHaveBeenCalled();
      expect(commands.filter((argv) => argv.includes("execute"))).toHaveLength(
        phase === "reset" ? 0 : 1,
      );
      const [row] = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId));
      expect(row?.status).toBe("ready");
    },
  );

  it("can checkpoint prepared local source after an unfinished first checkpoint while cold hydration fails closed", async () => {
    await recordedCheckpoint();
    await expect(ledger.currentForHydration(projectId)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    await expect(checkpoint()).resolves.toMatchObject({ commit_sha: sha });
    await expect(ledger.currentForHydration(projectId)).resolves.toMatchObject({
      status: "ready",
      sequence: 2,
    });
  });

  it("returns the completed intent after response loss without any new side effect", async () => {
    const intent = newUuidV7();
    const completed = await replay(intent);
    const pointer = await current();
    runtime.prepareLocalCheckpoint.mockClear();
    runtime.captureSource.mockClear();
    runtime.resumeAfterCheckpoint.mockClear();
    snapshots.create.mockClear();
    const stage = vi.spyOn(ledger, "stage");
    const finalize = vi.spyOn(ledger, "finalize");
    await expect(replay(intent)).resolves.toEqual(completed);
    expect(await current()).toBe(pointer);
    expect(await rows()).toHaveLength(1);
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(stage).not.toHaveBeenCalled();
    expect(finalize).not.toHaveBeenCalled();
    expect(recordFinalizedCheckpoint).toHaveBeenCalledTimes(2);
  });

  it("returns old completed history without rewinding a newer current pair", async () => {
    const old = newUuidV7();
    await replay(old);
    const newerSha = "b".repeat(40);
    runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
      commitSha: newerSha,
      wasRunning: true,
      databaseUsed: true,
    });
    runtime.captureSource.mockResolvedValueOnce({
      record: { ...record, id: crypto.randomUUID() },
      commit_sha: newerSha,
    });
    await expect(replay(newUuidV7())).resolves.toMatchObject({
      commit_sha: newerSha,
    });
    const newer = await current();
    const sequence = (await rows()).map((row) => row.sequence);
    await expect(replay(old)).resolves.toMatchObject({ commit_sha: sha });
    expect(await current()).toBe(newer);
    expect((await rows()).map((row) => row.sequence)).toEqual(sequence);
    expect(runtime.captureSource).toHaveBeenCalledTimes(2);
  });

  it("reuses a completed source receipt before registration after a lost response", async () => {
    const intent = newUuidV7();
    runtime.inspectSourceCapture.mockResolvedValueOnce({
      status: "ready",
      record,
      commit_sha: sha,
    });
    await expect(replay(intent)).resolves.toMatchObject({ commit_sha: sha });
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(await backups.get(projectId, intent)).toMatchObject({
      gitCommitSha: sha,
    });
  });

  it.each(["pending", "retiring", "failed"] as const)(
    "never recaptures a %s intent",
    async (status) => {
      runtime.inspectSourceCapture.mockResolvedValueOnce(
        status === "retiring" ? { status, record } : { status },
      );
      await expect(replay(newUuidV7())).rejects.toMatchObject({
        code:
          status === "failed"
            ? "workspace.unavailable"
            : "workspace.outcome_unknown",
      });
      expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
      expect(runtime.captureSource).not.toHaveBeenCalled();
      expect(snapshots.create).not.toHaveBeenCalled();
      expect(await current()).toBeNull();
    },
  );

  it.each(["stage", "finalize"] as const)(
    "observes a committed %s on the next same-intent call",
    async (phase) => {
      const intent = newUuidV7();
      const lost = async <T>(run: () => Promise<T>): Promise<T> => {
        await run();
        throw new Error("committed response lost");
      };
      const stage = ledger.stage.bind(ledger);
      const finalize = ledger.finalize.bind(ledger);
      const mutation =
        phase === "stage"
          ? vi
              .spyOn(ledger, "stage")
              .mockImplementationOnce((...args) => lost(() => stage(...args)))
          : vi
              .spyOn(ledger, "finalize")
              .mockImplementationOnce((...args) =>
                lost(() => finalize(...args)),
              );
      const inspection =
        phase === "stage"
          ? vi.spyOn(ledger, "inspectStaged").mockResolvedValueOnce(null)
          : vi.spyOn(ledger, "inspectFinalized").mockResolvedValueOnce(null);
      await expect(replay(intent)).rejects.toThrow();
      mutation.mockRestore();
      inspection.mockRestore();
      await expect(replay(intent)).resolves.toMatchObject({ commit_sha: sha });
      expect(await rows()).toHaveLength(1);
      expect((await rows())[0]?.status).toBe("ready");
      expect(runtime.captureSource).toHaveBeenCalledOnce();
      expect(snapshots.create).toHaveBeenCalledOnce();
    },
  );

  it("keeps a superseded staged intent fenced without runtime work or pointer rollback", async () => {
    const intent = newUuidV7();
    vi.spyOn(ledger, "finalize").mockRejectedValueOnce(
      new Error("lost before commit"),
    );
    await expect(replay(intent)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    await replay(newUuidV7());
    const newer = await current();
    runtime.prepareLocalCheckpoint.mockClear();
    await expect(replay(intent)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await current()).toBe(newer);
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(await rows()).toHaveLength(2);
  });

  it("never pairs a captured intent with a changed source revision on replay", async () => {
    const intent = newUuidV7();
    await backups.register(projectId, intent, sha, record);
    runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
      commitSha: "e".repeat(40),
      wasRunning: true,
      databaseUsed: true,
    });
    await expect(replay(intent)).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it("converges the same intent through immutable snapshot upload and service-return loss", async () => {
    const intent = newUuidV7();
    const bytes = new TextEncoder().encode(
      "CREATE TABLE example (id INTEGER);",
    );
    const hash = createHash("sha256").update(bytes).digest("hex");
    const objects = new Map<string, SnapshotObject>();
    let uploads = 0;
    const exportSql = vi.fn(async () => ({
      sizeBytes: bytes.length,
      sha256: hash,
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      }),
      cleanup: async () => {},
    }));
    const actualSnapshots = new DevelopmentDbSnapshotService(
      db,
      {
        exportSql,
        stageVerifiedSql: async () => {
          throw new Error("not an import");
        },
      },
      {
        head: async (key) => objects.get(key) ?? null,
        get: async () => {
          throw new Error("not an import");
        },
        putIfAbsent: async (key, stream, expected) => {
          const uploaded = new Uint8Array(
            await new Response(stream).arrayBuffer(),
          );
          expect(createHash("sha256").update(uploaded).digest("hex")).toBe(
            expected.sha256,
          );
          objects.set(key, expected);
          uploads++;
          throw new Error("upload committed; return lost");
        },
      },
    );
    const create = actualSnapshots.create.bind(actualSnapshots);
    vi.spyOn(actualSnapshots, "create").mockImplementationOnce(
      async (...args) => {
        await create(...args);
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("snapshot service return lost"),
        });
      },
    );
    const durable = new DevelopmentCheckpointService(
      runtime,
      coordinator,
      ledger,
      new WorkspaceSourceService(db),
      actualSnapshots,
      { runtime, backups },
    );
    const run = () =>
      durable.checkpoint({ projectId, intentId: intent, reason: "automatic" });
    await expect(run()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await rows()).toEqual([]);
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    const [saved] = await db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.sha256, hash));
    expect(saved?.status).toBe("ready");
    await expect(run()).resolves.toMatchObject({ commit_sha: sha });
    expect((await rows())[0]?.snapshotId).toBe(saved?.id);
    expect(await rows()).toHaveLength(1);
    expect(runtime.captureSource).toHaveBeenCalledOnce();
    expect(exportSql).toHaveBeenCalledTimes(2);
    expect(uploads).toBe(1);
    expect(objects.size).toBe(1);
  });

  it("recognizes ready intent completion after runtime resume failed", async () => {
    const intent = newUuidV7();
    runtime.resumeAfterCheckpoint.mockRejectedValueOnce(
      new Error("port not ready"),
    );
    await expect(replay(intent)).rejects.toMatchObject({
      code: "workspace.checkpoint_runtime_unavailable",
    });
    await expect(replay(intent)).resolves.toMatchObject({ commit_sha: sha });
    expect(await rows()).toHaveLength(1);
    expect(runtime.resumeAfterCheckpoint).toHaveBeenCalledOnce();
  });

  it("blocks uncertain continuity before capture, pairing or a manual release", async () => {
    await checkpoint();
    const pointer = await current();
    const desiredRelease = await desired();
    const history = await rows();
    runtime.captureSource.mockClear();
    snapshots.create.mockClear();
    runtime.prepareLocalCheckpoint.mockRejectedValueOnce(
      new VibeEasyError("workspace.source_continuity_unknown", {
        cause: new Error("newer Working B may be missing; saved A retained"),
      }),
    );
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.source_continuity_unknown",
    });
    expect(await current()).toBe(pointer);
    expect(await desired()).toBe(desiredRelease);
    expect(await rows()).toEqual(history);
    expect(runtime.captureSource).not.toHaveBeenCalled();
    expect(snapshots.create).not.toHaveBeenCalled();
  });

  it("retains a finalized save when coverage is refused and replay never covers newer activity", async () => {
    const intentId = newUuidV7();
    runtime.coverCheckpointContinuity.mockResolvedValueOnce(false);
    const service = releaseService();
    await expect(
      service.checkpoint({ projectId, intentId, reason: "manual" }),
    ).rejects.toMatchObject({
      code: "workspace.checkpoint_completion_unknown",
    });
    const saved = await current();
    const release = await desired();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    expect(saved).toBeTruthy();
    expect(release).toBeTruthy();
    const coverageCalls = runtime.coverCheckpointContinuity.mock.calls.length;
    await expect(
      service.checkpoint({ projectId, intentId, reason: "manual" }),
    ).resolves.toMatchObject({ commit_sha: sha });
    expect(await current()).toBe(saved);
    expect(await desired()).toBe(release);
    expect(runtime.coverCheckpointContinuity).toHaveBeenCalledTimes(
      coverageCalls,
    );
  });

  it("allows empty initialization only when no checkpoint metadata exists", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    const verify = vi.fn(async () => {});
    await expect(
      ledger.resolveForRestore(projectId, sha, verify),
    ).resolves.toBeNull();
    expect(verify).not.toHaveBeenCalled();
  });

  it("selects the current ready checkpoint only for the exact durable Git SHA", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    const staged = await recordedCheckpoint();
    await ledger.finalize(projectId, staged.id);
    const verify = vi.fn(async () => {});
    await expect(
      ledger.resolveForRestore(projectId, sha, verify),
    ).resolves.toMatchObject({
      id: staged.id,
      snapshotId,
    });
    expect(verify).toHaveBeenCalledWith(snapshotId);
    await expect(
      ledger.resolveForRestore(projectId, "c".repeat(40), verify),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
  });

  it("fails closed on an unfinished checkpoint without changing the pointer", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    await recordedCheckpoint();
    const verify = vi.fn(async () => {});
    await expect(
      ledger.resolveForRestore(projectId, sha, verify),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(verify).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("blocks an incomplete staged source mismatch instead of using an empty DB", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    await recordedCheckpoint();
    await expect(
      ledger.resolveForRestore(projectId, "d".repeat(40), async () => {}),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
  });
});
