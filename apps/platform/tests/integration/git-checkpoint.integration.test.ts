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
import { VibeEasyError } from "../../src/errors.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import { DevelopmentDbRestoreService } from "../../src/ide/development-db-restore.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { SandboxDevelopmentDbImporter } from "../../src/sandbox/development-db-import.js";
import { GitManager } from "../../src/sandbox/git.js";

describe("Git checkpoint persistence boundary", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const projectId = newUuidV7();
  const workspaceId = newUuidV7();
  const projectPublicId = "prj_01m39z16jyecrtbqaa3803s7gj";
  const sha = "a".repeat(40);
  const snapshotId = newUuidV7();
  const snapshots = {
    create: vi.fn(async () => ({ id: snapshotId })),
    verify: vi.fn(async () => {}),
  };
  const runtime = {
    ensure: vi.fn(async () => ({ status: "ready" as const })),
    prepareLocalCheckpoint: vi.fn(async () => ({
      commitSha: sha,
      wasRunning: true,
    })),
    publishPreparedCheckpoint: vi.fn(async () => ({
      commit_sha: sha,
      branch: "vibeeasy/dev",
    })),
    resumeAfterCheckpoint: vi.fn(async () => {}),
  };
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
          effect: async (_kind: unknown, run: () => Promise<unknown>) => run(),
        } as never),
    },
    { issuePreviewUrl: async () => "" },
    undefined,
    undefined,
    undefined,
    undefined,
    snapshots,
  );

  beforeEach(async () => {
    runtime.publishPreparedCheckpoint.mockClear();
    runtime.prepareLocalCheckpoint.mockClear();
    runtime.resumeAfterCheckpoint.mockClear();
    snapshots.create.mockClear();
    snapshots.verify.mockClear();
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Checkpoint test",
      slug: `checkpoint-${workspaceId}`,
    });
    await db.insert(schema.projects).values({
      id: projectId,
      workspaceId,
      name: "Checkpoint test",
      slug: "checkpoint",
    });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId,
      fullName: `vibeeasy/project-${projectId}`,
      providerRepositoryNumber: 123,
    });
    await db.insert(schema.developmentDbSnapshots).values({
      id: snapshotId,
      projectId,
      objectKey: `development-db/v1/${projectId}/${"b".repeat(64)}.sql`,
      sha256: "b".repeat(64),
      sizeBytes: 10,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
  });

  it("finalizes the verified Git revision with a development DB snapshot", async () => {
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).resolves.toMatchObject({ commit_sha: sha, branch: "vibeeasy/dev" });
    expect(runtime.prepareLocalCheckpoint).toHaveBeenCalledWith(
      projectId,
      expect.objectContaining({ branch: "vibeeasy/dev" }),
      undefined,
      expect.objectContaining({ deadlineMs: expect.any(Number) }),
    );
    expect(runtime.publishPreparedCheckpoint).toHaveBeenCalledWith(
      projectId,
      sha,
      expect.objectContaining({ deadlineMs: expect.any(Number) }),
    );
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const [checkpoint] = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(
        eq(
          schema.developmentCheckpoints.id,
          project?.currentDevelopmentCheckpointId ?? "",
        ),
      );
    expect(checkpoint).toMatchObject({
      sourceSha: sha,
      snapshotId,
      status: "ready",
    });
    await expect(
      service.ensure({ userId: "test" } as never, projectPublicId),
    ).resolves.toMatchObject({ workspace: { status: "ready" } });
    const [afterEnsure] = await db
      .select({ current: schema.projects.currentDevelopmentCheckpointId })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(afterEnsure?.current).toBe(checkpoint?.id);
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).resolves.toMatchObject({ commit_sha: sha });
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(1);
  });

  it("stages a verified snapshot before Git publication under the checkpoint sequence", async () => {
    const events: string[] = [];
    runtime.prepareLocalCheckpoint.mockImplementationOnce(async () => {
      events.push("quiesce_and_prepare");
      return { commitSha: sha, wasRunning: true };
    });
    snapshots.create.mockImplementationOnce(async () => {
      events.push("snapshot");
      return { id: snapshotId };
    });
    runtime.publishPreparedCheckpoint.mockImplementationOnce(async () => {
      const [staged] = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId));
      expect(staged?.status).toBe("staged");
      events.push("publish");
      return { commit_sha: sha, branch: "vibeeasy/dev" };
    });
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    expect(events).toEqual(["quiesce_and_prepare", "snapshot", "publish"]);
  });

  it("does not stage or publish when the shared checkpoint budget expires after export", async () => {
    const realNow = Date.now.bind(Date);
    let advanceMs = 0;
    const clock = vi
      .spyOn(Date, "now")
      .mockImplementation(() => realNow() + advanceMs);
    snapshots.create.mockImplementationOnce(async () => {
      advanceMs = 301_000;
      return { id: snapshotId };
    });
    try {
      await expect(
        service.checkpoint({ userId: "test" } as never, projectPublicId),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
      const rows = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId));
      expect(rows).toHaveLength(0);
    } finally {
      clock.mockRestore();
    }
  });

  it("does not publish source when snapshot export or verification fails", async () => {
    snapshots.create.mockRejectedValueOnce(new Error("export_failed"));
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toThrow("export_failed");
    expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).toHaveBeenCalledWith(
      projectId,
      true,
      expect.objectContaining({ deadlineMs: expect.any(Number) }),
    );
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(0);
  });

  it("unknown snapshot completion cannot stage source or restart preview", async () => {
    snapshots.create.mockRejectedValueOnce(
      new VibeEasyError("workspace.outcome_unknown", {
        cause: new Error("snapshot_command_unknown"),
      }),
    );
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    expect(
      await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId)),
    ).toEqual([]);
  });

  it("unknown fresh Git observation retains the staged pair without cutover or restart", async () => {
    runtime.publishPreparedCheckpoint.mockImplementationOnce(async () => {
      let fetches = 0;
      return new GitManager().publishPreparedCheckpoint(
        {
          runCommand: async ({ argv }: { argv: string[] }) => {
            if (argv.includes("fetch")) fetches++;
            return {
              kind: "result",
              exit_code: 0,
              stdout: argv.includes("rev-parse") ? sha : "",
              stderr: "",
              timed_out: false,
              truncated: false,
              execution_outcome: fetches === 2 ? "unknown" : "completed",
            };
          },
        } as never,
        sha,
      );
    });
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.resumeAfterCheckpoint).not.toHaveBeenCalled();
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(project?.currentDevelopmentCheckpointId).toBeNull();
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toMatchObject([
      { status: "staged", sourceSha: sha, snapshotId },
    ]);
  });

  it.each(["reset", "import"])(
    "unknown DB %s preserves staged SQL and durable checkpoint",
    async (phase) => {
      await service.checkpoint({ userId: "test" } as never, projectPublicId);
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

  it("does not publish when the snapshot object cannot be verified", async () => {
    snapshots.verify.mockRejectedValueOnce(new Error("object_unverified"));
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toThrow("object_unverified");
    expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(0);
  });

  it("does not publish when durable staged metadata cannot claim the snapshot", async () => {
    snapshots.create.mockResolvedValueOnce({ id: newUuidV7() });
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(runtime.publishPreparedCheckpoint).not.toHaveBeenCalled();
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(0);
  });

  it("keeps a staged pair off the current pointer until a failed push is reconciled", async () => {
    runtime.publishPreparedCheckpoint.mockRejectedValueOnce(
      new Error("response_lost"),
    );
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    let [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(project?.currentDevelopmentCheckpointId).toBeNull();
    const [staged] = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(staged).toMatchObject({
      sourceSha: sha,
      snapshotId,
      status: "staged",
    });

    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(project?.currentDevelopmentCheckpointId).toBe(staged?.id);
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(1);
  });

  it("reconciles finalization failure against the same staged pair", async () => {
    const finalize = vi
      .spyOn(DevelopmentCheckpointLedger.prototype, "finalize")
      .mockRejectedValueOnce(new Error("database_response_lost"));
    try {
      await expect(
        service.checkpoint({ userId: "test" } as never, projectPublicId),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      const [staged] = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId));
      expect(staged?.status).toBe("staged");
      await service.checkpoint({ userId: "test" } as never, projectPublicId);
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId));
      expect(project?.currentDevelopmentCheckpointId).toBe(staged?.id);
    } finally {
      finalize.mockRestore();
    }
  });

  it("recognizes a committed finalization after its response is lost", async () => {
    const original = DevelopmentCheckpointLedger.prototype.finalize;
    const finalize = vi
      .spyOn(DevelopmentCheckpointLedger.prototype, "finalize")
      .mockImplementationOnce(async function (
        this: DevelopmentCheckpointLedger,
        project,
        checkpoint,
      ) {
        await original.call(this, project, checkpoint);
        throw new Error("response_lost_after_commit");
      });
    try {
      await expect(
        service.checkpoint({ userId: "test" } as never, projectPublicId),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId));
      const currentId = project?.currentDevelopmentCheckpointId;
      expect(currentId).toBeTruthy();
      await service.checkpoint({ userId: "test" } as never, projectPublicId);
      const [after] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId));
      expect(after?.currentDevelopmentCheckpointId).toBe(currentId);
    } finally {
      finalize.mockRestore();
    }
  });

  it("keeps a newer DB-only checkpoint distinct and fences stale finalization", async () => {
    const secondSnapshotId = newUuidV7();
    await db.insert(schema.developmentDbSnapshots).values({
      id: secondSnapshotId,
      projectId,
      objectKey: `development-db/v1/${projectId}/${"c".repeat(64)}.sql`,
      sha256: "c".repeat(64),
      sizeBytes: 11,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    const ledger = new DevelopmentCheckpointLedger(db);
    const old = await ledger.stage(projectId, sha, snapshotId);
    const newer = await ledger.stage(projectId, sha, secondSnapshotId);
    await expect(ledger.finalize(projectId, old.id)).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    const ready = await ledger.finalize(projectId, newer.id);
    expect(ready).toMatchObject({
      sourceSha: sha,
      snapshotId: secondSnapshotId,
      status: "ready",
    });
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(project?.currentDevelopmentCheckpointId).toBe(newer.id);
  });

  it("preserves the previous ready pointer when a new DB-only pair cannot publish", async () => {
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const [before] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const secondSnapshotId = newUuidV7();
    await db.insert(schema.developmentDbSnapshots).values({
      id: secondSnapshotId,
      projectId,
      objectKey: `development-db/v1/${projectId}/${"d".repeat(64)}.sql`,
      sha256: "d".repeat(64),
      sizeBytes: 12,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    snapshots.create.mockResolvedValueOnce({ id: secondSnapshotId });
    runtime.publishPreparedCheckpoint.mockRejectedValueOnce(
      new Error("remote_diverged"),
    );
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    const [after] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(after?.currentDevelopmentCheckpointId).toBe(
      before?.currentDevelopmentCheckpointId,
    );
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows.map((row) => row.status).sort()).toEqual(["ready", "staged"]);
  });

  it("creates a new current identity for DB-only changes at the same source SHA", async () => {
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const [before] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const secondSnapshotId = newUuidV7();
    await db.insert(schema.developmentDbSnapshots).values({
      id: secondSnapshotId,
      projectId,
      objectKey: `development-db/v1/${projectId}/${"e".repeat(64)}.sql`,
      sha256: "e".repeat(64),
      sizeBytes: 13,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    snapshots.create.mockResolvedValueOnce({ id: secondSnapshotId });
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const [after] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(after?.currentDevelopmentCheckpointId).not.toBe(
      before?.currentDevelopmentCheckpointId,
    );
    const rows = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.projectId, projectId));
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.sourceSha)).toEqual([sha, sha]);
  });

  it("retains a ready checkpoint when the dev server cannot restart", async () => {
    runtime.resumeAfterCheckpoint.mockRejectedValueOnce(
      new Error("port_not_ready"),
    );
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).rejects.toMatchObject({
      code: "workspace.checkpoint_runtime_unavailable",
    });
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const [checkpoint] = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(
        eq(
          schema.developmentCheckpoints.id,
          project?.currentDevelopmentCheckpointId ?? "",
        ),
      );
    expect(checkpoint).toMatchObject({
      sourceSha: sha,
      snapshotId,
      status: "ready",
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
    const staged = await ledger.stage(projectId, sha, snapshotId);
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

  it("reconciles a staged pair only after its snapshot verifies", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    const staged = await ledger.stage(projectId, sha, snapshotId);
    await expect(
      ledger.resolveForRestore(projectId, sha, async () => {
        throw new Error("missing R2 object");
      }),
    ).rejects.toThrow("missing R2 object");
    const [before] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(before?.currentDevelopmentCheckpointId).toBeNull();
    const resolved = await ledger.resolveForRestore(
      projectId,
      sha,
      async () => {},
    );
    expect(resolved).toMatchObject({ id: staged.id, status: "ready" });
    const [after] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(after?.currentDevelopmentCheckpointId).toBe(staged.id);
  });

  it("blocks an incomplete staged source mismatch instead of using an empty DB", async () => {
    const ledger = new DevelopmentCheckpointLedger(db);
    await ledger.stage(projectId, sha, snapshotId);
    await expect(
      ledger.resolveForRestore(projectId, "d".repeat(40), async () => {}),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
  });
});
