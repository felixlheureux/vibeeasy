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
import { DevelopmentSourceBackupService } from "../../src/development-source-backups/service.js";
import { VibeEasyError } from "../../src/errors.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../../src/ide/development-db-restore.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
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
    publishPreparedCheckpoint: vi.fn(async () => {
      throw Error("GitHub is forbidden in checkpoint");
    }),
    resumeAfterCheckpoint: vi.fn(async () => {}),
    captureSource: vi.fn(async (_project: string, _operation: string) => ({
      record: { ...record, id: crypto.randomUUID() },
      commit_sha: sha,
    })),
    inspectSourceCapture: vi.fn(
      async (_project: string, _operation: string) =>
        null as
          | null
          | { status: "failed" }
          | {
              status: "ready";
              record: typeof record;
              commit_sha: string;
            },
    ),
    verifySource: vi.fn(async () => {}),
    restoreSource: vi.fn(async () => {}),
  };
  const verifyObject = vi.fn(async () => true);
  const backups = new DevelopmentSourceBackupService(db, verifyObject);
  const ledger = new DevelopmentCheckpointLedger(db);
  const service = new HeadlessIdeService(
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
    {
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
    },
    { issuePreviewUrl: async () => "" },
    undefined,
    undefined,
    undefined,
    undefined,
    snapshots,
    ledger,
    { runtime, backups },
  );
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
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId,
      fullName: `vibeeasy/project-${projectId}`,
      providerRepositoryNumber: 123,
    });
    await snapshot();
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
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
    expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
    const [row] = await rows();
    expect(row).toMatchObject({ status: "ready", snapshotId, sourceSha: null });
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
      expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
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
    runtime.inspectSourceCapture.mockResolvedValueOnce({
      status: "ready",
      record,
      commit_sha: sha,
    });
    await expect(checkpoint()).resolves.toMatchObject({ commit_sha: sha });
    expect(runtime.captureSource).toHaveBeenCalledOnce();
    expect(runtime.inspectSourceCapture).toHaveBeenCalledOnce();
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
    runtime.inspectSourceCapture.mockResolvedValueOnce({ status: "failed" });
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
