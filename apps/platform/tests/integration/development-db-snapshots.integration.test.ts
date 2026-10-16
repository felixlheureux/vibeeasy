import { createHash } from "node:crypto";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  createDatabaseScope,
  type DatabaseScope,
} from "../../src/database-scope.js";
import { DevelopmentDbSnapshotService } from "../../src/development-db-snapshots/service.js";
import type {
  DevelopmentDbSnapshotRuntime,
  DevelopmentDbSnapshotStore,
  SnapshotObject,
} from "../../src/development-db-snapshots/types.js";
import { VibeEasyError } from "../../src/errors.js";

const sql =
  "CREATE TABLE private_note (body TEXT); INSERT INTO private_note VALUES ('sensitive customer value');";
const bytes = new TextEncoder().encode(sql);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const stream = () =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

describe("development DB snapshot durable transitions", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;
  const workspaceId = newUuidV7();
  const projectA = newUuidV7();
  const projectB = newUuidV7();
  const projectUnsupported = newUuidV7();
  const objects = new Map<string, { info: SnapshotObject; data: Uint8Array }>();
  let failBeforeCommit = false;
  let failAfterCommit = false;
  let failFinalization = false;
  let unsupported = false;
  let cleanupUnknown = false;
  const runtime: DevelopmentDbSnapshotRuntime = {
    async exportSql() {
      if (unsupported)
        throw new VibeEasyError("workspace.snapshot_unsupported", {
          cause: new Error("snapshot_virtual_tables_unsupported"),
        });
      return {
        sizeBytes: bytes.length,
        sha256,
        stream: stream(),
        async cleanup() {
          if (cleanupUnknown)
            throw new VibeEasyError("workspace.outcome_unknown", {
              cause: new Error("cleanup_command_unknown"),
            });
        },
      };
    },
    async stageVerifiedSql(_projectId, input, size, hash) {
      const data = new Uint8Array(await new Response(input).arrayBuffer());
      if (
        data.length !== size ||
        createHash("sha256").update(data).digest("hex") !== hash
      )
        throw new Error("snapshot_restore_integrity_mismatch");
      return { path: "/private/verified.sql", async cleanup() {} };
    },
  };
  const store: DevelopmentDbSnapshotStore = {
    async head(key) {
      return objects.get(key)?.info ?? null;
    },
    async putIfAbsent(key, input, expected) {
      if (failBeforeCommit) throw new Error(`provider failed: ${sql}`);
      const data = new Uint8Array(await new Response(input).arrayBuffer());
      if (
        data.length !== expected.sizeBytes ||
        createHash("sha256").update(data).digest("hex") !== expected.sha256
      )
        throw new Error("checksum rejected");
      if (!objects.has(key)) objects.set(key, { info: expected, data });
      if (failFinalization) {
        await db
          .delete(schema.developmentDbSnapshots)
          .where(eq(schema.developmentDbSnapshots.projectId, projectB));
      }
      if (failAfterCommit) throw new Error(`provider response lost: ${sql}`);
    },
    async get(key) {
      const object = objects.get(key);
      return object
        ? {
            object: object.info,
            stream: new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(object.data);
                controller.close();
              },
            }),
          }
        : null;
    },
  };
  const service = new DevelopmentDbSnapshotService(db, runtime, store);

  it("closes the snapshot metadata client while an R2 upload is held", async () => {
    const projectId = newUuidV7();
    await db.insert(schema.projects).values({
      id: projectId,
      workspaceId,
      name: "Held upload",
      slug: projectId,
      databaseEnabled: true,
    });
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const clients: Array<{ _ending: boolean }> = [];
    let live = 0;
    const scoped: DatabaseScope = (action) =>
      createDatabaseScope(inject("databaseUrl"))(async (connected) => {
        clients.push(connected.$client as unknown as { _ending: boolean });
        live++;
        try {
          return await action(connected);
        } finally {
          live--;
        }
      });
    const heldStore: DevelopmentDbSnapshotStore = {
      ...store,
      head: async (key) => objects.get(key)?.info ?? null,
      putIfAbsent: async (key, input, expected) => {
        entered.resolve();
        await release.promise;
        objects.set(key, {
          info: expected,
          data: new Uint8Array(await new Response(input).arrayBuffer()),
        });
      },
    };
    const pending = new DevelopmentDbSnapshotService(
      scoped,
      runtime,
      heldStore,
    ).create(projectId);
    void pending.catch(() => {});
    try {
      await entered.promise;
      expect(live).toBe(0);
      expect(clients).toHaveLength(1);
      expect(clients[0]?._ending).toBe(true);
      const [intent] = await db
        .select()
        .from(schema.developmentDbSnapshots)
        .where(eq(schema.developmentDbSnapshots.projectId, projectId));
      expect(intent?.status).toBe("staging");
      release.resolve();
      await expect(pending).resolves.toMatchObject({ status: "ready" });
      expect(clients.length).toBeGreaterThan(1);
      expect(clients.every((client) => client._ending)).toBe(true);
    } finally {
      release.resolve();
      await Promise.allSettled([pending]);
      await db.delete(schema.projects).where(eq(schema.projects.id, projectId));
      objects.delete(`development-db/v1/${projectId}/${sha256}.sql`);
    }
  });

  beforeAll(async () => {
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Snapshot tests",
      slug: `snapshot-${workspaceId}`,
    });
    await db.insert(schema.projects).values([
      {
        databaseEnabled: true,
        id: projectA,
        workspaceId,
        name: "Project A",
        slug: "snapshot-a",
      },
      {
        databaseEnabled: true,
        id: projectB,
        workspaceId,
        name: "Project B",
        slug: "snapshot-b",
      },
      {
        databaseEnabled: true,
        id: projectUnsupported,
        workspaceId,
        name: "Unsupported",
        slug: "snapshot-unsupported",
      },
    ]);
  });
  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await dbHandle.close();
  });

  it("keeps a failed upload staged, then reconciles an upload with a lost response", async () => {
    failBeforeCommit = true;
    const failure = await service
      .create(projectA)
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "workspace.outcome_unknown" });
    expect(failure.cause).toMatchObject({
      message: expect.stringContaining("provider failed"),
    });
    expect(JSON.stringify(failure)).not.toContain("sensitive customer value");
    const [staged] = await db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.projectId, projectA));
    expect(staged?.status).toBe("staging");

    failBeforeCommit = false;
    failAfterCommit = true;
    const ready = await service.create(projectA);
    expect(ready.status).toBe("ready");
    expect(ready.id).toBe(staged?.id);
    expect(objects.size).toBe(1);
    expect((await service.create(projectA)).id).toBe(ready.id);
    failAfterCommit = false;
  });

  it("does not create snapshot metadata for an unsupported local D1 shape", async () => {
    unsupported = true;
    try {
      await expect(service.create(projectUnsupported)).rejects.toMatchObject({
        code: "workspace.snapshot_unsupported",
      });
      expect(
        await db
          .select()
          .from(schema.developmentDbSnapshots)
          .where(
            eq(schema.developmentDbSnapshots.projectId, projectUnsupported),
          ),
      ).toEqual([]);
    } finally {
      unsupported = false;
    }
  });

  it("scopes reads to Project ownership and blocks missing, wrong-size, and corrupt objects", async () => {
    const [ready] = await db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.projectId, projectA));
    if (!ready) throw new Error("missing fixture");
    await expect(
      service.stageForImport(projectB, ready.id),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    const object = objects.get(ready.objectKey);
    if (!object) throw new Error("missing object fixture");
    objects.delete(ready.objectKey);
    await expect(
      service.stageForImport(projectA, ready.id),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    objects.set(ready.objectKey, {
      ...object,
      info: { ...object.info, sizeBytes: 1 },
    });
    await expect(
      service.stageForImport(projectA, ready.id),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    objects.set(ready.objectKey, {
      ...object,
      data: new TextEncoder().encode("corrupt"),
    });
    await expect(service.stageForImport(projectA, ready.id)).rejects.toThrow(
      "snapshot_restore_integrity_mismatch",
    );
    objects.set(ready.objectKey, object);
    await expect(
      service.stageForImport(projectA, ready.id),
    ).resolves.toMatchObject({ path: "/private/verified.sql" });
  });

  it("retains an orphaned object after metadata finalization fails, then recovers it", async () => {
    failFinalization = true;
    await expect(service.create(projectB)).rejects.toMatchObject({
      code: "workspace.unavailable",
    });
    expect(objects.size).toBe(2);
    failFinalization = false;
    const ready = await service.create(projectB);
    expect(ready.status).toBe("ready");
    expect(objects.size).toBe(2);
  });
  it("preserves already-ready snapshot identity when cleanup command completion is unknown", async () => {
    const [before] = await db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(eq(schema.developmentDbSnapshots.projectId, projectA));
    cleanupUnknown = true;
    try {
      await expect(service.create(projectA)).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      const rows = await db
        .select()
        .from(schema.developmentDbSnapshots)
        .where(eq(schema.developmentDbSnapshots.projectId, projectA));
      expect(rows).toMatchObject([{ id: before?.id, status: "ready" }]);
    } finally {
      cleanupUnknown = false;
    }
    expect((await service.create(projectA)).id).toBe(before?.id);
  });
});
