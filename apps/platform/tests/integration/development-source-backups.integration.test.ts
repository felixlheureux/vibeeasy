import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  DevelopmentSourceBackupService,
  sourceBackupRecord,
} from "../../src/development-source-backups/service.js";

describe("source backup metadata on real PostgreSQL", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;
  const workspaceId = newUuidV7(),
    projectId = newUuidV7(),
    otherProjectId = newUuidV7();
  const service = new DevelopmentSourceBackupService(db);
  const record = {
    id: crypto.randomUUID(),
    dir: "/workspace/project" as const,
    size: 100,
    sha256: "a".repeat(64),
    format: "tar+zstd/1" as const,
  };
  const operationId = newUuidV7(),
    commit = "b".repeat(40);
  beforeAll(async () => {
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Source backup tests",
      slug: `source-${workspaceId}`,
    });
    await db.insert(schema.projects).values([
      {
        databaseEnabled: true,
        id: projectId,
        workspaceId,
        name: "Source A",
        slug: "source-a",
      },
      {
        databaseEnabled: true,
        id: otherProjectId,
        workspaceId,
        name: "Source B",
        slug: "source-b",
      },
    ]);
  });
  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await dbHandle.close();
  });
  it("reconstructs an exact record and converges after a lost metadata return without advancing checkpoints", async () => {
    await service.register(projectId, operationId, commit, record);
    const row = await service.register(projectId, operationId, commit, record);
    expect(sourceBackupRecord(row)).toEqual(record);
    expect(await service.get(otherProjectId, operationId)).toBeNull();
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(project?.currentDevelopmentCheckpointId).toBeNull();
  });
  it("rejects changed records, source revisions and cross-Project operation/provider reuse", async () => {
    for (const input of [
      { ...record, size: 101 },
      { ...record, sha256: "c".repeat(64) },
      { ...record, id: crypto.randomUUID() },
    ])
      await expect(
        service.register(projectId, operationId, commit, input),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
    await expect(
      service.register(projectId, operationId, "c".repeat(40), record),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    await expect(
      service.register(otherProjectId, operationId, commit, record),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    await expect(
      service.register(otherProjectId, newUuidV7(), commit, record),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });
  it("enforces provider integrity checks and Project ownership in the database itself", async () => {
    const base = {
      projectId,
      providerBackupId: crypto.randomUUID(),
      dir: record.dir,
      sizeBytes: record.size,
      sha256: record.sha256,
      format: record.format,
      gitCommitSha: commit,
    };
    for (const changed of [
      { dir: "/workspace/other" },
      { sizeBytes: 0 },
      { sizeBytes: -1 },
      { sizeBytes: Number.MAX_SAFE_INTEGER + 1 },
      { sha256: "invalid" },
      { format: "tar/2" },
      { gitCommitSha: "invalid" },
      { projectId: newUuidV7() },
    ])
      await expect(
        db
          .insert(schema.developmentSourceBackups)
          .values({ ...base, ...changed, id: newUuidV7() }),
      ).rejects.toThrow();
  });
});
