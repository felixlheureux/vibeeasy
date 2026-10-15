import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { PostgresFixture } from "../../../../tests/cloud/providers/postgres.js";
import { fixture as productionFixture } from "./support/production-migration-fixture.js";

describe("cloud fixture snapshot ownership cleanup", async () => {
  const databaseUrl = inject("databaseUrl");
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: databaseUrl },
  });
  const db = dbHandle.db;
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
      {
        databaseEnabled: true,
        id: projectId,
        workspaceId,
        name: "Owned",
        slug: projectId,
      },
      {
        databaseEnabled: true,
        id: otherProjectId,
        workspaceId,
        name: "Other",
        slug: otherProjectId,
      },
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
    await dbHandle.close();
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

describe("cloud fixture production ownership cleanup", () => {
  it("retains Project/source/production ownership without verified provider cleanup", async () => {
    const f = await productionFixture(inject("databaseUrl"));
    const events: string[] = [];
    const fixture = new PostgresFixture(
      { databaseUrl: inject("databaseUrl"), destructiveTestsAllowed: true },
      async () => {
        events.push("snapshot");
      },
      async () => {
        events.push("source");
      },
    );
    try {
      await expect(fixture.cleanup({ projectId: f.projectId })).rejects.toThrow(
        "production ownership requires verified provider cleanup",
      );
      expect(events).toEqual([]);
      expect(
        await f.db.query.projects.findFirst({
          where: eq(schema.projects.id, f.projectId),
        }),
      ).toBeDefined();
      expect(
        await f.db.query.productionDatabases.findFirst({
          where: eq(schema.productionDatabases.projectId, f.projectId),
        }),
      ).toBeDefined();
    } finally {
      await fixture.close();
      await f.cleanup();
    }
  });

  it("keeps records after uncertain production cleanup and removes source only after provider confirmation", async () => {
    const f = await productionFixture(inject("databaseUrl"));
    const events: string[] = [];
    let unknown = true;
    const fixture = new PostgresFixture(
      { databaseUrl: inject("databaseUrl"), destructiveTestsAllowed: true },
      async () => {
        events.push("snapshot");
      },
      async () => {
        events.push("source");
      },
      async (id) => {
        expect(id).toBe(f.projectId);
        events.push("production");
        if (unknown) throw new Error("production deletion unknown");
        await f.db
          .delete(schema.productionDatabases)
          .where(eq(schema.productionDatabases.projectId, id));
      },
    );
    try {
      await expect(fixture.cleanup({ projectId: f.projectId })).rejects.toThrow(
        "production deletion unknown",
      );
      expect(events).toEqual(["production"]);
      expect(
        await f.db.query.deployments.findFirst({
          where: eq(schema.deployments.id, f.deploymentId),
        }),
      ).toBeDefined();
      unknown = false;
      await fixture.cleanup({ projectId: f.projectId });
      expect(events).toEqual([
        "production",
        "production",
        "snapshot",
        "source",
      ]);
      expect(
        await f.db.query.projects.findFirst({
          where: eq(schema.projects.id, f.projectId),
        }),
      ).toBeUndefined();
    } finally {
      await fixture.close();
      await f.cleanup();
    }
  });
});
