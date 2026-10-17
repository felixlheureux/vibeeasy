import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { SourceRevisionLedger } from "../../src/development-source/ledger.js";
import { encodeSourceManifest } from "../../src/development-source/manifest.js";
import { BackgroundSourceSaveService } from "../../src/development-source/save-service.js";

const workspaceId = newUuidV7();
const userId = newUuidV7();
const projectId = newUuidV7();
const generation = newUuidV7();
const entry = {
  path: "src/main.ts",
  sha256: "a".repeat(64),
  size: 1,
  executable: false,
  type: "file" as const,
};

describe("background source save with real PostgreSQL", () => {
  let fixture: Awaited<ReturnType<typeof createConnectedDatabase>>;
  let connected = 0;
  const withDatabase = async <T>(
    action: (ledger: SourceRevisionLedger) => Promise<T>,
  ): Promise<T> => {
    const handle = await createConnectedDatabase({
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
    });
    connected++;
    try {
      return await action(new SourceRevisionLedger(handle.db));
    } finally {
      await handle.close();
      connected--;
    }
  };
  const scoped = {
    saveState: (...args: Parameters<SourceRevisionLedger["saveState"]>) =>
      withDatabase((db) => db.saveState(...args)),
    advanceWriterEpoch: (
      ...args: Parameters<SourceRevisionLedger["advanceWriterEpoch"]>
    ) => withDatabase((db) => db.advanceWriterEpoch(...args)),
    claim: (...args: Parameters<SourceRevisionLedger["claim"]>) =>
      withDatabase((db) => db.claim(...args)),
    inspect: (...args: Parameters<SourceRevisionLedger["inspect"]>) =>
      withDatabase((db) => db.inspect(...args)),
    stageManifest: (
      ...args: Parameters<SourceRevisionLedger["stageManifest"]>
    ) => withDatabase((db) => db.stageManifest(...args)),
    publish: (...args: Parameters<SourceRevisionLedger["publish"]>) =>
      withDatabase((db) => db.publish(...args)),
    completeNoChange: (
      ...args: Parameters<SourceRevisionLedger["completeNoChange"]>
    ) => withDatabase((db) => db.completeNoChange(...args)),
  };

  beforeAll(async () => {
    fixture = await createConnectedDatabase({
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
    });
    await fixture.db.insert(schema.user).values({
      id: userId,
      name: "Source save",
      email: `${userId}@example.invalid`,
    });
    await fixture.db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Source save", slug: workspaceId });
    await fixture.db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
    await fixture.db.insert(schema.projects).values({
      id: projectId,
      workspaceId,
      name: "Source save",
      slug: projectId,
      databaseEnabled: false,
    });
  });
  afterAll(async () => {
    try {
      await fixture?.db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await fixture?.db.delete(schema.user).where(eq(schema.user.id, userId));
    } finally {
      await fixture?.close();
    }
  });

  it("holds no SQL connection through upload, then publishes and leaves a later generation pending", async () => {
    const revision = await encodeSourceManifest([entry]);
    const firstId = newUuidV7();
    const capture = {
      attempt: firstId,
      generation,
      ...revision,
      stagedIndices: [0],
    };
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let stored = false;
    const store = {
      readManifest: vi.fn(async () => (stored ? revision : null)),
      ensureRevision: vi.fn(async () => {
        expect(connected).toBe(0);
        await held;
        expect(connected).toBe(0);
        return revision;
      }),
    };
    const lane = {
      inspectGeneration: vi.fn(async () => generation),
      captureSourceFiles: vi.fn(async (attempt: string) => ({
        ...capture,
        attempt,
      })),
      inspectSourceCapture: vi.fn(async () => capture),
      inspectSourceCaptureIfPresent: vi.fn(async () => capture),
      openCapturedFile: vi.fn(async () => new Uint8Array([97])),
      releaseSourceCapture: vi.fn(async () => {}),
    };
    const service = new BackgroundSourceSaveService(
      scoped,
      store as never,
      lane,
      60_000,
    );
    const saving = service.save({
      userId,
      projectId,
      attemptId: firstId,
      capturedGeneration: 4,
    });
    await vi.waitFor(() => expect(store.ensureRevision).toHaveBeenCalledOnce());
    const [pending] = await fixture.db
      .select({
        active: schema.projects.activeSourceAttemptId,
        head: schema.projects.latestSavedSourceRevisionId,
      })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(pending).toEqual({ active: firstId, head: null });
    expect(connected).toBe(0);
    release();
    await expect(saving).resolves.toMatchObject({
      outcome: "saved",
      capturedGeneration: 4,
    });
    const [saved] = await fixture.db
      .select({ head: schema.projects.latestSavedSourceRevisionId })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(saved?.head).toBe(firstId);
    const next = await scoped.saveState(projectId, userId);
    expect(next.savedGeneration).toBe(4);
    expect(next.activeAttemptId).toBeNull();
    stored = true;
    const noChangeId = newUuidV7();
    await expect(
      service.save({
        userId,
        projectId,
        attemptId: noChangeId,
        capturedGeneration: 5,
      }),
    ).resolves.toMatchObject({
      outcome: "no_change",
      revision: revision.revision,
    });
    const [afterNoChange] = await fixture.db
      .select({
        head: schema.projects.latestSavedSourceRevisionId,
        active: schema.projects.activeSourceAttemptId,
      })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(afterNoChange).toEqual({ head: firstId, active: null });
    expect(store.ensureRevision).toHaveBeenCalledOnce();

    const recoveredId = newUuidV7();
    const recoveredEpoch = await scoped.advanceWriterEpoch(projectId, userId);
    await scoped.claim({
      projectId,
      userId,
      attemptId: recoveredId,
      writerEpoch: recoveredEpoch,
      capturedGeneration: 5,
    });
    lane.inspectSourceCaptureIfPresent.mockResolvedValueOnce(null as never);
    await expect(
      service.save({
        userId,
        projectId,
        attemptId: recoveredId,
        capturedGeneration: 99,
      }),
    ).resolves.toMatchObject({ outcome: "no_change", capturedGeneration: 5 });

    const laterId = newUuidV7();
    const laterRevision = await encodeSourceManifest([
      { ...entry, sha256: "b".repeat(64) },
    ]);
    lane.captureSourceFiles.mockResolvedValueOnce({
      ...capture,
      attempt: laterId,
      ...laterRevision,
    });
    let releaseLater!: () => void;
    const heldLater = new Promise<void>((resolve) => {
      releaseLater = resolve;
    });
    store.ensureRevision.mockImplementationOnce(async () => {
      expect(connected).toBe(0);
      await heldLater;
      return laterRevision;
    });
    const later = service.save({
      userId,
      projectId,
      attemptId: laterId,
      capturedGeneration: 6,
    });
    await vi.waitFor(() =>
      expect(store.ensureRevision).toHaveBeenCalledTimes(2),
    );
    await fixture.db
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
    releaseLater();
    await expect(later).resolves.toMatchObject({
      outcome: "unknown",
      phase: "publication",
    });
    const [afterRevocation] = await fixture.db
      .select({ head: schema.projects.latestSavedSourceRevisionId })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(afterRevocation?.head).toBe(firstId);
  });
});
