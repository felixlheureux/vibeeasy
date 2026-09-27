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

vi.mock("@cloudflare/sandbox", () => ({
  BackupExpiredError: class BackupExpiredError extends Error {},
  BackupNotFoundError: class BackupNotFoundError extends Error {},
  BackupRestoreError: class BackupRestoreError extends Error {},
  getSandbox: vi.fn(),
}));

import type { TemplatePublicationRuntime } from "../../src/templates/publication.js";
import { TemplatePublicationService } from "../../src/templates/publication.js";

const sha = "a".repeat(40);
const backupHandle = { version: 1 as const, id: newUuidV7() };

describe("template publication with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  let key: string;
  let versionId: string;
  const prepare = vi.fn(async () => ({
    backupHandle,
    runtimeCompatibilityVersion: 1,
  }));
  const runtime: TemplatePublicationRuntime = {
    prepare,
  };
  const service = new TemplatePublicationService(db, runtime);

  beforeEach(async () => {
    key = `t-${newUuidV7().slice(0, 8)}`;
    versionId = newUuidV7();
    prepare
      .mockReset()
      .mockResolvedValue({ backupHandle, runtimeCompatibilityVersion: 1 });
    await db.insert(schema.projectTemplates).values({ key });
    await db.insert(schema.projectTemplateVersions).values({
      id: versionId,
      templateKey: key,
      version: "1",
      sourceRepository: "vibeeasy/starter",
    });
  });
  afterEach(async () => {
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: null })
      .where(eq(schema.projectTemplates.key, key));
    await db
      .delete(schema.projectTemplatePublications)
      .where(eq(schema.projectTemplatePublications.versionId, versionId));
    await db
      .delete(schema.projectTemplateVersions)
      .where(eq(schema.projectTemplateVersions.templateKey, key));
    await db
      .delete(schema.projectTemplates)
      .where(eq(schema.projectTemplates.key, key));
  });

  it("verifies a restored prepared tree before atomically activating, then replays", async () => {
    expect(await service.publish(key, "1", sha)).toEqual({
      versionId,
      status: "published",
    });
    const [template] = await db
      .select()
      .from(schema.projectTemplates)
      .where(eq(schema.projectTemplates.key, key));
    const [publication] = await db
      .select()
      .from(schema.projectTemplatePublications)
      .where(eq(schema.projectTemplatePublications.versionId, versionId));
    expect(template?.activeVersionId).toBe(versionId);
    expect(publication).toMatchObject({
      sourceSha: sha,
      runtimeCompatibilityVersion: 1,
      backupHandle,
    });
    expect(prepare).toHaveBeenCalledWith("vibeeasy/starter", sha);
    expect(await service.publish(key, "1", sha)).toEqual({
      versionId,
      status: "already_published",
    });
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("does not activate after restore failure and permits retry", async () => {
    prepare.mockRejectedValueOnce(
      new Error("Template backup restore verification failed"),
    );
    await expect(service.publish(key, "1", sha)).rejects.toThrow(
      "restore verification failed",
    );
    const [template] = await db
      .select()
      .from(schema.projectTemplates)
      .where(eq(schema.projectTemplates.key, key));
    expect(template?.activeVersionId).toBeNull();
    expect(await service.publish(key, "1", sha)).toMatchObject({
      status: "published",
    });
  });

  it("serializes concurrent activation and retains a prior active version on a later failure", async () => {
    const result = await Promise.all([
      service.publish(key, "1", sha),
      service.publish(key, "1", sha),
    ]);
    expect(result.map((item) => item.status).sort()).toEqual([
      "already_published",
      "published",
    ]);
    const secondId = newUuidV7();
    await db.insert(schema.projectTemplateVersions).values({
      id: secondId,
      templateKey: key,
      version: "2",
      sourceRepository: "vibeeasy/starter",
    });
    prepare.mockRejectedValueOnce(
      new Error("Template backup restore verification failed"),
    );
    await expect(service.publish(key, "2", sha)).rejects.toThrow();
    const [template] = await db
      .select()
      .from(schema.projectTemplates)
      .where(eq(schema.projectTemplates.key, key));
    expect(template?.activeVersionId).toBe(versionId);
  });
});
