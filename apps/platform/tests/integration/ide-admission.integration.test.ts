import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, type Database, schema } from "@vibeeasy/db";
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
import {
  createDatabaseScope,
  type DatabaseScope,
} from "../../src/database-scope.js";
import { DevelopmentSourceBackupService } from "../../src/development-source-backups/service.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import { DevelopmentCheckpointLedger } from "../../src/ide/development-checkpoints.js";
import {
  createScopedCheckpointLedger,
  createScopedWorkspaceSource,
} from "../../src/ide/scoped-persistence.js";
import {
  HeadlessIdeService,
  type IdeDatabaseScope,
} from "../../src/ide/service.js";
import { createWorkspaceAdmission } from "../../src/ide/workspace-admission-client.js";
import { createScopedProjects } from "../../src/projects/scoped-service.js";
import { ProjectsService } from "../../src/projects/service.js";

const databaseUrl = inject("databaseUrl");
const adminHandle = await createConnectedDatabase(databaseUrl);
const admin = adminHandle.db;
const releaseAdmissions: (() => void)[] = [];
const ownedOperations: Promise<unknown>[] = [];
function track<T>(pending: Promise<T>): Promise<T> {
  ownedOperations.push(pending);
  void pending.catch(() => {});
  return pending;
}
let projectId: string;
let workspaceId: string;
let userId: string;

beforeEach(async () => {
  projectId = newUuidV7();
  workspaceId = newUuidV7();
  userId = `admission-${newUuidV7()}`;
  await admin.insert(schema.user).values({
    id: userId,
    name: "Admission",
    email: `${userId}@example.invalid`,
  });
  await admin
    .insert(schema.workspaces)
    .values({ id: workspaceId, name: "Admission", slug: workspaceId });
  await admin
    .insert(schema.workspaceMembers)
    .values({ workspaceId, userId, role: "owner" });
  await admin.insert(schema.projects).values({
    databaseEnabled: true,
    id: projectId,
    workspaceId,
    name: "Admission",
    slug: "admission",
  });
});
afterEach(async () => {
  for (const release of releaseAdmissions.splice(0)) release();
  await Promise.allSettled(ownedOperations.splice(0));
  await admin
    .delete(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId));
  await admin.delete(schema.user).where(eq(schema.user.id, userId));
});

import { afterAll } from "vitest";

afterAll(() => adminHandle.close());

/** Controlled admission barrier, actual application authorization and real clients. */
function fixture(
  options: {
    breakPre?: boolean;
    failPost?: boolean;
    mismatch?: boolean;
    failMark?: boolean;
    failState?: boolean;
    observations?: boolean;
    rejectAdmission?: boolean;
    signal?: AbortSignal;
    refuseRelease?: boolean;
  } = {},
) {
  const queued = Promise.withResolvers<void>();
  const admit = Promise.withResolvers<void>();
  releaseAdmissions.push(() => admit.resolve());
  const scopes: Database[] = [];
  let live = 0;
  const operationSql: DatabaseScope = (action) =>
    createDatabaseScope(databaseUrl)(async (db) => {
      scopes.push(db);
      live++;
      try {
        return await action(db);
      } finally {
        live--;
      }
    });
  let admitted = false;
  const runtime = {
    listFiles: vi.fn(async () => [] as string[]),
    inspect: vi.fn(async () => ({
      status: "cold" as const,
      compute: "cold" as const,
      source: "cold" as const,
      dev_process: "not_running" as const,
      semantic_process: "not_running" as const,
      command: { status: "idle" as const },
      observed_at: 123,
    })),
    logs: vi.fn(async () => ({
      stdout: "",
      stderr: "",
      truncated: false,
      status: "not_ready",
    })),
    processes: vi.fn(async () => []),
    readImage: vi.fn(async () => ({
      path: "run/result.png",
      mime_type: "image/png" as const,
      width: 8,
      height: 4,
      bytes: new Uint8Array([1, 2, 3]),
    })),
    readFile: vi.fn(async () => new TextEncoder().encode("fresh")),
    ensure: vi.fn(async () => ({ status: "ready" as const })),
    startExec: vi.fn(
      async (
        _projectId: string,
        _source: unknown,
        _argv: unknown,
        executionId: string,
      ) => ({
        executionId,
        status: "terminal" as const,
        commandStatus: "exited",
        activity: "settled" as const,
        executionOutcome: "completed" as const,
        exitCode: 0,
        signal: null,
        outputFailure: false,
        truncated: false,
        stdout: "",
        stderr: "",
        stdoutCursor: 0,
        stderrCursor: 0,
      }),
    ),
    prepareLocalCheckpoint: vi.fn(async () => {
      throw new Error("unexpected capture");
    }),
  };
  const release = vi.fn(async () => {
    admitted = false;
    return !options.refuseRelease;
  });
  const stub = {
    claimWorkspaceMutation: async () => {
      expect(live).toBe(0);
      expect(scopes).toHaveLength(1);
      // Scope cleanup has actually disconnected PostgreSQL before queue admission.
      expect(
        (scopes[0]?.$client as unknown as { _ending: boolean } | undefined)
          ?._ending,
      ).toBe(true);
      queued.resolve();
      await admit.promise;
      if (options.rejectAdmission) throw new Error("admission rejected");
      expect(live).toBe(0);
      admitted = true;
      return {
        status: "admitted" as const,
        owner: {
          token: crypto.randomUUID(),
          epoch: 1,
          operationId: crypto.randomUUID(),
        },
      };
    },
    releaseWorkspaceMutation: release,
    inspectWorkspaceCompletion: async () => false,
    currentSourceGeneration: async () => 0,
    advanceSourceGeneration: async () => 1,
  };
  const coordinator = createWorkspaceAdmission(
    {
      idFromName: () => "id",
      getByName: () => stub,
    } as never,
    options.signal,
  );
  const unavailableUrl = new URL(databaseUrl);
  unavailableUrl.pathname = `/missing_${projectId.replaceAll("-", "")}`;
  const scope: IdeDatabaseScope = async (action) => {
    const index = scopes.length;
    const databaseScope = createDatabaseScope(
      options.failPost && index > 0 ? unavailableUrl.toString() : databaseUrl,
    );
    return databaseScope(async (db) => {
      scopes.push(db);
      live++;
      try {
        if (index > 0 && !options.observations) expect(admitted).toBe(true);
        const projects = new ProjectsService(db);
        const result = await action({ projects });
        if (index === 0 && options.breakPre) {
          const { rows } = await db.$client.query<{ pid: number }>(
            "SELECT pg_backend_pid() AS pid",
          );
          const failed = new Promise<Error>((resolve) =>
            db.$client.once("error", resolve),
          );
          await admin.$client.query("SELECT pg_terminate_backend($1)", [
            rows[0]?.pid,
          ]);
          await failed;
          await expect(db.$client.query("SELECT 1")).rejects.toThrow(
            "not queryable",
          );
        }
        return result;
      } finally {
        live--;
      }
    });
  };
  // Failure injection stays at the application-owned scope boundary, never a fake DB.
  const withScope: IdeDatabaseScope = async (action) => {
    return scope(async (context) => {
      if (scopes.length > 1 && options.mismatch) {
        const authorize = context.projects.getAuthorizedProject.bind(
          context.projects,
        );
        context.projects.getAuthorizedProject = async (...args) => ({
          ...(await authorize(...args)),
          id: newUuidV7() as never,
        });
      }
      if (scopes.length > 1 && options.failState) {
        context.projects.markDevelopmentStarted = async () => {
          throw new Error("history unavailable");
        };
      }
      return action(context);
    });
  };
  const mark = vi.fn(async () => {
    expect(admitted).toBe(true);
    if (options.failMark) throw new Error("maintenance unavailable");
  });
  runtime.startExec.mockImplementation(
    async (_projectId, _source, _argv, executionId) => {
      expect(mark).toHaveBeenCalledWith(projectId);
      return {
        executionId,
        status: "terminal" as const,
        commandStatus: "exited",
        activity: "settled" as const,
        executionOutcome: "completed" as const,
        exitCode: 0,
        signal: null,
        outputFailure: false,
        truncated: false,
        stdout: "",
        stderr: "",
        stdoutCursor: 0,
        stderrCursor: 0,
      };
    },
  );
  const service = new HeadlessIdeService(
    withScope,
    coordinator,
    mark,
    (lease) =>
      new AdmittedIdeOperations(
        null,
        createScopedProjects(operationSql, DEFAULT_QUOTA_POLICY.projects),
        runtime as never,
        lease,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        createScopedCheckpointLedger(operationSql),
        undefined,
        createScopedWorkspaceSource(operationSql),
        undefined,
      ),
  );
  const read = () =>
    track(
      service.readText({ userId }, formatProjectId(projectId), "README.md"),
    );
  return {
    service,
    mark,
    read,
    runtime,
    queued,
    admit,
    release,
    scopes,
    live: () => live,
  };
}

describe("Project admission PostgreSQL and authorization lifetime", () => {
  it("blocks runtime side effects when the durable activity mark fails", async () => {
    const f = fixture({ failMark: true });
    const pending = track(
      f.service.exec({ userId }, formatProjectId(projectId), ["true"]),
    );
    const rejected = expect(pending).rejects.toThrow("maintenance unavailable");
    await f.queued.promise;
    expect(f.mark).not.toHaveBeenCalled();
    f.admit.resolve();
    await rejected;
    expect(f.runtime.startExec).not.toHaveBeenCalled();
    expect(f.release).toHaveBeenCalledOnce();
  });
  it("discards a broken pre-admission client and reads on a fresh client", async () => {
    const f = fixture({ breakPre: true });
    const pending = f.read();
    await f.queued.promise;
    expect(f.live()).toBe(0);
    f.admit.resolve();
    expect(await pending).toMatchObject({ content: "fresh" });
    expect(await developmentState()).toBe("started");
    expect(f.scopes.length).toBeGreaterThan(2);
    expect(f.scopes[0]?.$client).not.toBe(f.scopes[1]?.$client);
    expect(f.scopes.every((db) => db.$client._ending)).toBe(true);
    expect(f.live()).toBe(0);
    expect(f.release).toHaveBeenCalledOnce();
  });

  it("rejects membership changed while queued before runtime access", async () => {
    const f = fixture();
    const pending = f.read();
    const rejected = expect(pending).rejects.toMatchObject({
      code: "workspace.not_found",
    });
    await f.queued.promise;
    await admin
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
    f.admit.resolve();
    await rejected;
    expect(await developmentState()).toBe("not_started");
    expect(f.runtime.readFile).not.toHaveBeenCalled();
    expect(f.release).toHaveBeenCalledOnce();
    expect(f.live()).toBe(0);
  });

  it("closes every SQL client during a held native read and rejects revoked publication", async () => {
    const f = fixture();
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    releaseAdmissions.push(() => release.resolve());
    f.runtime.readFile.mockImplementationOnce(async () => {
      expect(f.live()).toBe(0);
      expect(
        f.scopes.every(
          (db) => (db.$client as unknown as { _ending: boolean })._ending,
        ),
      ).toBe(true);
      entered.resolve();
      await release.promise;
      return new TextEncoder().encode("unpublished");
    });
    const pending = f.read();
    const rejected = expect(pending).rejects.toMatchObject({
      code: "workspace.not_found",
    });
    await f.queued.promise;
    f.admit.resolve();
    await entered.promise;
    await admin
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
    release.resolve();
    await rejected;
    expect(f.release).toHaveBeenCalledOnce();
    expect(f.live()).toBe(0);
  });

  it.each(["failure", "identity"])(
    "releases a clean lease on post-admission %s rejection",
    async (reason) => {
      const f = fixture({
        failPost: reason === "failure",
        mismatch: reason === "identity",
      });
      const pending = f.read();
      const rejected =
        reason === "failure"
          ? expect(pending).rejects.toThrow("does not exist")
          : expect(pending).rejects.toMatchObject({
              code: "project.not_found",
            });
      await f.queued.promise;
      f.admit.resolve();
      await rejected;
      expect(await developmentState()).toBe("not_started");
      expect(f.runtime.readFile).not.toHaveBeenCalled();
      expect(f.release).toHaveBeenCalledOnce();
      expect(f.live()).toBe(0);
    },
  );

  it("loads a checkpoint finalized while queued from post-admission truth", async () => {
    const f = fixture();
    const pending = f.read();
    await f.queued.promise;
    const backup = await new DevelopmentSourceBackupService(admin).register(
      projectId,
      newUuidV7(),
      "a".repeat(40),
      {
        id: crypto.randomUUID(),
        dir: "/workspace/project",
        size: 10,
        sha256: "b".repeat(64),
        format: "tar+zstd/1",
      },
    );
    const snapshotId = newUuidV7();
    await admin.insert(schema.developmentDbSnapshots).values({
      id: snapshotId,
      projectId,
      objectKey: `admission/${snapshotId}`,
      sha256: "c".repeat(64),
      sizeBytes: 10,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    const ledger = new DevelopmentCheckpointLedger(admin);
    const staged = await ledger.stage(projectId, backup.id, snapshotId);
    await ledger.finalize(projectId, staged.id);
    f.admit.resolve();
    await pending;
    expect(f.runtime.readFile).toHaveBeenCalledWith(
      projectId,
      expect.objectContaining({
        checkpoint: expect.objectContaining({ commitSha: "a".repeat(40) }),
        template: expect.objectContaining({ bootstrapAllowed: false }),
      }),
      "README.md",
    );
    expect(f.release).toHaveBeenCalledOnce();
  });

  it.each(["ensure", "exec", "checkpoint"])(
    "%s also reauthorizes after admission",
    async (operation) => {
      const f = fixture();
      const actor = { userId };
      const publicId = formatProjectId(projectId);
      const pending = track(
        operation === "ensure"
          ? f.service.ensure(actor, publicId)
          : operation === "exec"
            ? f.service.exec(actor, publicId, ["true"])
            : f.service.checkpoint(actor, publicId),
      );
      const rejected = expect(pending).rejects.toMatchObject({
        code: "workspace.not_found",
      });
      await f.queued.promise;
      await admin
        .delete(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
      f.admit.resolve();
      await rejected;
      expect(await developmentState()).toBe("not_started");
      expect(f.runtime.ensure).not.toHaveBeenCalled();
      expect(f.runtime.startExec).not.toHaveBeenCalled();
      expect(f.runtime.prepareLocalCheckpoint).not.toHaveBeenCalled();
      expect(f.release).toHaveBeenCalledOnce();
    },
  );
});

async function developmentState() {
  const [row] = await admin
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId));
  return row?.developmentState;
}

describe("first developer admission history", () => {
  it.each(["read", "ensure", "edit", "listFiles"])(
    "marks %s before runtime work, including failure",
    async (operation) => {
      const f = fixture();
      const failure = new Error("controlled runtime failure");
      f.runtime.readFile.mockRejectedValueOnce(failure);
      f.runtime.ensure.mockRejectedValueOnce(failure);
      f.runtime.listFiles.mockRejectedValueOnce(failure);
      const actor = { userId };
      const id = formatProjectId(projectId);
      const pending = track(
        operation === "read"
          ? f.read()
          : operation === "ensure"
            ? f.service.ensure(actor, id)
            : operation === "edit"
              ? f.service.editFile(actor, id, {
                  path: "README.md",
                  old_text: "fresh",
                  new_text: "changed",
                })
              : f.service.listFiles(actor, id),
      );
      const rejected = expect(pending).rejects.toBe(failure);
      await f.queued.promise;
      expect(await developmentState()).toBe("not_started");
      f.admit.resolve();
      await rejected;
      expect(await developmentState()).toBe("started");
      expect(f.release).toHaveBeenCalledOnce();
    },
  );

  it("stops before maintenance/runtime when history persistence fails", async () => {
    const f = fixture({ failState: true });
    const pending = f.read();
    const rejected = expect(pending).rejects.toThrow("history unavailable");
    await f.queued.promise;
    f.admit.resolve();
    await rejected;
    expect(await developmentState()).toBe("not_started");
    expect(f.mark).not.toHaveBeenCalled();
    expect(f.runtime.readFile).not.toHaveBeenCalled();
    expect(f.release).toHaveBeenCalledOnce();
  });
});

it("passive observations and metadata preserve new, unknown and started history", async () => {
  const f = fixture({ observations: true });
  const actor = { userId };
  const id = formatProjectId(projectId);
  const projects = new ProjectsService(admin);
  for (const state of ["not_started", null, "started"] as const) {
    await admin
      .update(schema.projects)
      .set({ developmentState: state })
      .where(eq(schema.projects.id, projectId));
    const expected = state ?? "unknown";
    expect((await projects.get(actor, id)).development_state).toBe(expected);
    expect((await projects.list(actor)).projects[0]?.development_state).toBe(
      expected,
    );
    expect(
      (await projects.rename(actor, id, { name: "Renamed Project" }))
        .development_state,
    ).toBe(expected);
    expect((await projects.enableDatabase(actor, id)).development_state).toBe(
      expected,
    );
    await f.service.state(actor, id);
    await f.service.logs(actor, id);
    await f.service.processes(actor, id);
    expect(await developmentState()).toBe(state);
  }
  expect(f.mark).not.toHaveBeenCalled();
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(f.runtime.readFile).not.toHaveBeenCalled();
});

it("rejects unauthorized developer admission before acquiring a lease", async () => {
  const f = fixture();
  await expect(
    f.service.ensure({ userId: "unrelated" }, formatProjectId(projectId)),
  ).rejects.toMatchObject({ code: "workspace.not_found" });
  expect(await developmentState()).toBe("not_started");
  expect(f.mark).not.toHaveBeenCalled();
  expect(f.runtime.ensure).not.toHaveBeenCalled();
});

it("a rejected lease admission does not mark history or enter runtime", async () => {
  const f = fixture({ rejectAdmission: true });
  const pending = f.read();
  const rejected = expect(pending).rejects.toMatchObject({
    code: "workspace.outcome_unknown",
  });
  await f.queued.promise;
  f.admit.resolve();
  await rejected;
  expect(await developmentState()).toBe("not_started");
  expect(f.mark).not.toHaveBeenCalled();
  expect(f.runtime.readFile).not.toHaveBeenCalled();
});

it("successful source inspection and a later recovered admission retain started", async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const f = fixture();
    const pending = f.read();
    await f.queued.promise;
    f.admit.resolve();
    expect(await pending).toMatchObject({ content: "fresh" });
    expect(await developmentState()).toBe("started");
  }
});

it("observes images with fresh authorization but no mutation admission or development mark", async () => {
  const f = fixture({ observations: true });
  expect(
    await f.service.readImage(
      { userId },
      formatProjectId(projectId),
      "run/result.png",
    ),
  ).toMatchObject({
    path: "run/result.png",
    mime_type: "image/png",
  });
  expect(f.runtime.readImage).toHaveBeenCalledExactlyOnceWith(
    projectId,
    "run/result.png",
  );
  expect(f.mark).not.toHaveBeenCalled();
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(f.release).not.toHaveBeenCalled();
  expect(
    (
      await admin.query.projects.findFirst({
        where: eq(schema.projects.id, projectId),
      })
    )?.developmentState,
  ).toBe("not_started");
});
it("denies cross-Project image reads before runtime access", async () => {
  const f = fixture({ rejectAdmission: true });
  await expect(
    f.service.readImage(
      { userId: "other" },
      formatProjectId(projectId),
      "result.png",
    ),
  ).rejects.toMatchObject({ code: "workspace.not_found" });
  expect(f.runtime.readImage).not.toHaveBeenCalled();
});
it("keeps passive image reads available when mutation admission fails", async () => {
  const f = fixture({ rejectAdmission: true, observations: true });
  await expect(
    f.service.readImage({ userId }, formatProjectId(projectId), "result.png"),
  ).resolves.toMatchObject({ path: "run/result.png" });
  expect(f.runtime.readImage).toHaveBeenCalledOnce();
  expect(f.release).not.toHaveBeenCalled();
  expect(f.mark).not.toHaveBeenCalled();
});
