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

describe("Git checkpoint persistence boundary", () => {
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
  });
  afterEach(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
  });

  it("returns the verified Git revision without publishing a workspace snapshot", async () => {
    await expect(
      service.checkpoint({ userId: "test" } as never, projectPublicId),
    ).resolves.toMatchObject({ commit_sha: sha, branch: "vibeeasy/dev" });
    expect(runtime.checkpoint).toHaveBeenCalledExactlyOnceWith(
      projectId,
      {
        repository_full_name: `vibeeasy/project-${projectId}`,
        repository_id: 123,
        branch: "vibeeasy/dev",
      },
      undefined,
    );
  });
});
