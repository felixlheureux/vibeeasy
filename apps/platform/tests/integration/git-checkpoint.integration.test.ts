import { createHash } from "node:crypto";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  inject,
  it,
  vi,
} from "vitest";
import { createDatabaseScope } from "../../src/database-scope.js";
import { DevelopmentDbSnapshotService } from "../../src/development-db-snapshots/service.js";
import type { SnapshotObject } from "../../src/development-db-snapshots/types.js";
import type { SourceBackupReceipt } from "../../src/development-source-backups/record.js";
import { DevelopmentSourceBackupService } from "../../src/development-source-backups/service.js";
import { VibeEasyError } from "../../src/errors.js";
import {
  AdmittedIdeOperations,
  type WorkspaceCoordinator,
} from "../../src/ide/admitted-operations.js";
import { AutomaticDevelopmentCheckpointService } from "../../src/ide/automatic-checkpoint.js";
import { DevelopmentCheckpointService } from "../../src/ide/development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../../src/ide/development-db-restore.js";
import { IdleRetirementService } from "../../src/ide/idle-retirement.js";
import { WorkspaceSourceService } from "../../src/ide/workspace-source.js";
import { SandboxDevelopmentDbImporter } from "../../src/sandbox/development-db-import.js";

describe("DirectoryBackup checkpoint persistence boundary", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const projectId = newUuidV7(),
    workspaceId = newUuidV7(),
    snapshotId = newUuidV7();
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
    prepareLocalCheckpoint: vi.fn(async () => ({
      commitSha: sha,
      wasRunning: true,
    })),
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
  const backups = new DevelopmentSourceBackupService(db, verifyObject);
  const ledger = new DevelopmentCheckpointLedger(db);
  const coordinator: WorkspaceCoordinator = {
    withProjectLease: async (_id, action) =>
      action({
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
  const service = new AdmittedIdeOperations(
    db,
    {
      getAuthorizedActiveProject: async () => ({
        id: projectId,
        publicId: projectPublicId,
        workspaceId,
      }),
      touchActivity: async () => {},
    } as never,
    runtime as never,
    coordinator,
    { issuePreviewUrl: async () => "" },
    undefined,
    undefined,
    undefined,
    undefined,
    snapshots,
    ledger,
    { runtime, backups },
  );
  const reusable = new DevelopmentCheckpointService(
    runtime,
    coordinator,
    ledger,
    new WorkspaceSourceService(db),
    snapshots,
    { runtime, backups },
  );
  const replay = (intentId: string) =>
    reusable.checkpoint({ projectId, intentId, reason: "automatic" });
  const checkpoint = () =>
    service.checkpoint({ userId: "test" } as never, projectPublicId);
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
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Checkpoint test",
      slug: `checkpoint-${workspaceId}`,
    });
    await db.insert(schema.projects).values({
      id: projectId,
      workspaceId,
      name: "Checkpoint",
      slug: "checkpoint",
    });
    await snapshot();
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
  });

  const automatic = () =>
    new AutomaticDevelopmentCheckpointService(
      createDatabaseScope({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      }),
      coordinator,
      (scopedDb, admitted) =>
        new DevelopmentCheckpointService(
          runtime,
          admitted,
          new DevelopmentCheckpointLedger(scopedDb),
          new WorkspaceSourceService(scopedDb),
          snapshots,
          {
            runtime,
            backups: new DevelopmentSourceBackupService(scopedDb, verifyObject),
          },
        ),
      async () => true,
    );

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
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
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
      (scopedDb, admitted) =>
        new DevelopmentCheckpointService(
          runtime,
          admitted,
          new DevelopmentCheckpointLedger(scopedDb),
          new WorkspaceSourceService(scopedDb),
          snapshots,
          {
            runtime,
            backups: new DevelopmentSourceBackupService(scopedDb, verifyObject),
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

  it("clean retirement rereads active Project truth after admission before any compute call", async () => {
    const retire = vi.fn(async () => "retired" as const);
    const service = new IdleRetirementService(
      createDatabaseScope({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      }),
      coordinator,
      retire,
    );
    await db
      .update(schema.projects)
      .set({ archivedAt: new Date() })
      .where(eq(schema.projects.id, projectId));
    await expect(service.retire(projectId, newUuidV7())).rejects.toMatchObject({
      code: "project.archived",
    });
    expect(retire).not.toHaveBeenCalled();
  });

  it("automatic checkpoint checks fresh active Project truth before touching runtime", async () => {
    await db
      .update(schema.projects)
      .set({ archivedAt: new Date() })
      .where(eq(schema.projects.id, projectId));
    await expect(
      automatic().checkpoint(projectId, newUuidV7()),
    ).rejects.toMatchObject({ code: "project.archived" });
    expect(runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
    expect(await current()).toBeNull();
  });

  it("finalizes only the verified exact source/DB pair with no GitHub calls", async () => {
    const events: string[] = [];
    runtime.prepareLocalCheckpoint.mockImplementationOnce(async () => {
      events.push("quiesce");
      return { commitSha: sha, wasRunning: true };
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
    await expect(checkpoint()).resolves.toEqual({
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
      elapsed = 301_000;
      return { id: snapshotId };
    });
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    expect(await rows()).toEqual([]);
  });

  it("keeps the durable current pair when restart fails", async () => {
    runtime.resumeAfterCheckpoint.mockRejectedValueOnce(
      new Error("port not ready"),
    );
    await expect(checkpoint()).rejects.toMatchObject({
      code: "workspace.checkpoint_runtime_unavailable",
    });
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
  });

  it("returns old completed history without rewinding a newer current pair", async () => {
    const old = newUuidV7();
    await replay(old);
    const newerSha = "b".repeat(40);
    runtime.prepareLocalCheckpoint.mockResolvedValueOnce({
      commitSha: newerSha,
      wasRunning: true,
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
