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
import { HeadlessIdeService } from "../../src/ide/service.js";

describe("checkpoint snapshot persistence", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const projectId = newUuidV7();
  const workspaceId = newUuidV7();
  const projectPublicId = "prj_01m39z16jyecrtbqaa3803s7gj";
  const sha = "a".repeat(40);
  const runtime = {
    checkpoint: vi.fn(async () => ({
      commit_sha: sha,
      branch: "vibeeasy/dev",
    })),
    createCheckpointSnapshot: vi.fn(async () => ({
      backup_handle: { version: 1, id: newUuidV7() },
      dependency_fingerprint: "b".repeat(64),
      runtime_compatibility_version: 1,
    })),
  };
  const service = new HeadlessIdeService(
    db,
    {
      getAuthorizedActiveProject: async () => ({
        id: projectId,
        publicId: projectPublicId,
        workspaceId,
      }),
    } as never,
    runtime as never,
    { withProjectLease: async (_id, action) => action() },
    { issuePreviewUrl: async () => "" },
  );

  beforeEach(async () => {
    runtime.checkpoint.mockClear();
    runtime.createCheckpointSnapshot
      .mockReset()
      .mockImplementation(async () => ({
        backup_handle: { version: 1, id: newUuidV7() },
        dependency_fingerprint: "b".repeat(64),
        runtime_compatibility_version: 1,
      }));
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Snapshot test",
      slug: `snapshot-${workspaceId}`,
    });
    await db.insert(schema.projects).values({
      id: projectId,
      workspaceId,
      name: "Snapshot test",
      slug: "snapshot",
    });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId,
      fullName: `vibeeasy/project-${projectId}`,
      providerRepositoryNumber: 123,
    });
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
  });

  it("keeps a verified Git checkpoint successful when backup fails, then stores and refreshes exact-revision metadata", async () => {
    runtime.createCheckpointSnapshot.mockRejectedValueOnce(
      new Error("R2 unavailable"),
    );
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).resolves.toMatchObject({ commit_sha: sha });
    expect(
      await db
        .select()
        .from(schema.projectWorkspaceSnapshots)
        .where(eq(schema.projectWorkspaceSnapshots.projectId, projectId)),
    ).toHaveLength(0);

    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const [first] = await db
      .select()
      .from(schema.projectWorkspaceSnapshots)
      .where(eq(schema.projectWorkspaceSnapshots.projectId, projectId));
    expect(first).toMatchObject({
      sourceSha: sha,
      dependencyFingerprint: "b".repeat(64),
      runtimeCompatibilityVersion: 1,
    });
    await service.checkpoint({ userId: "test" } as never, projectPublicId);
    const [refreshed] = await db
      .select()
      .from(schema.projectWorkspaceSnapshots)
      .where(eq(schema.projectWorkspaceSnapshots.projectId, projectId));
    expect(refreshed?.id).toBe(first?.id);
    expect(refreshed?.backupHandle).not.toEqual(first?.backupHandle);
    expect(runtime.checkpoint).toHaveBeenCalledTimes(3);
  });
});
