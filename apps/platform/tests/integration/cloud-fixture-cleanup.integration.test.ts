import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { PostgresFixture } from "../../../../tests/cloud/providers/postgres.js";

describe("cloud fixture snapshot ownership cleanup", () => {
  const databaseUrl = inject("databaseUrl");
  const db = createDb({ HYPERDRIVE: { connectionString: databaseUrl } });
  const workspaceId = newUuidV7();
  const projectId = newUuidV7();
  const otherProjectId = newUuidV7();
  const keys = ["a", "b"].map(
    (hash) => `development-db/v1/${projectId}/${hash.repeat(64)}.sql`,
  );
  let unknown = true;
  const deleted: string[][] = [];
  const fixture = new PostgresFixture(
    { databaseUrl, destructiveTestsAllowed: true },
    async (owner, objects) => {
      expect(owner).toBe(projectId);
      expect(objects.sort()).toEqual(keys);
      deleted.push(objects);
      if (unknown) throw new Error("deletion outcome unknown");
    },
  );
  beforeAll(async () => {
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Cleanup fixture", slug: workspaceId });
    await db.insert(schema.projects).values([
      { id: projectId, workspaceId, name: "Owned", slug: projectId },
      { id: otherProjectId, workspaceId, name: "Other", slug: otherProjectId },
    ]);
    await db.insert(schema.developmentDbSnapshots).values([
      ...keys.map((objectKey, index) => ({
        id: newUuidV7(),
        projectId,
        objectKey,
        sha256: (index ? "b" : "a").repeat(64),
        sizeBytes: 1,
        formatVersion: 1,
        status: index ? ("ready" as const) : ("staging" as const),
        readyAt: index ? new Date() : null,
      })),
      {
        id: newUuidV7(),
        projectId: otherProjectId,
        objectKey: `development-db/v1/${otherProjectId}/${"c".repeat(64)}.sql`,
        sha256: "c".repeat(64),
        sizeBytes: 1,
        formatVersion: 1,
      },
    ]);
  });
  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await fixture.close();
    await db.$client.end();
  });
  it("preserves durable ownership on unknown deletion, then removes only verified owned objects and rows", async () => {
    await expect(fixture.cleanup({ projectId })).rejects.toThrow(
      "deletion outcome unknown",
    );
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.id, projectId),
      }),
    ).toBeDefined();
    expect(
      await db.query.developmentDbSnapshots.findMany({
        where: eq(schema.developmentDbSnapshots.projectId, projectId),
      }),
    ).toHaveLength(2);
    unknown = false;
    await fixture.cleanup({ projectId });
    expect(deleted).toHaveLength(2);
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.id, projectId),
      }),
    ).toBeUndefined();
    expect(
      await db.query.developmentDbSnapshots.findMany({
        where: eq(schema.developmentDbSnapshots.projectId, projectId),
      }),
    ).toHaveLength(0);
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.id, otherProjectId),
      }),
    ).toBeDefined();
    expect(
      await db.query.developmentDbSnapshots.findMany({
        where: eq(schema.developmentDbSnapshots.projectId, otherProjectId),
      }),
    ).toHaveLength(1);
  });
});
