import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { SourceRevisionLedger } from "../../src/development-source/ledger.js";
import { encodeSourceManifest } from "../../src/development-source/manifest.js";

describe("source revision publication on PostgreSQL", () => {
  const handles: Array<Awaited<ReturnType<typeof createConnectedDatabase>>> =
    [];
  const workspaceId = newUuidV7();
  const userId = newUuidV7();
  const projectId = newUuidV7();
  const otherProjectId = newUuidV7();
  const raceProjectId = newUuidV7();
  const revision = {
    revision: "",
    manifest: { format: "vibeeasy-source/1" as const, entries: [] },
  };
  const connect = async () => {
    const handle = await createConnectedDatabase({
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
    });
    handles.push(handle);
    return handle.db;
  };
  let db: Awaited<ReturnType<typeof connect>>;

  beforeAll(async () => {
    db = await connect();
    revision.revision = (await encodeSourceManifest([])).revision;
    await db.insert(schema.user).values({
      id: userId,
      name: "Source ledger",
      email: `${userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Source ledger", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
    await db.insert(schema.projects).values([
      {
        id: projectId,
        workspaceId,
        name: "A",
        slug: projectId,
        databaseEnabled: false,
      },
      {
        id: otherProjectId,
        workspaceId,
        name: "B",
        slug: otherProjectId,
        databaseEnabled: false,
      },
      {
        id: raceProjectId,
        workspaceId,
        name: "Race",
        slug: raceProjectId,
        databaseEnabled: false,
      },
    ]);
  });
  afterAll(async () => {
    try {
      await db
        ?.delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await db?.delete(schema.user).where(eq(schema.user.id, userId));
    } finally {
      await Promise.all(handles.map((handle) => handle.close()));
    }
  });

  it("serializes duplicate claims and publication, then inspects a lost response without rewinding", async () => {
    const left = new SourceRevisionLedger(db);
    const right = new SourceRevisionLedger(await connect());
    const epoch = await left.advanceWriterEpoch(projectId, userId);
    const attemptId = newUuidV7();
    const input = {
      projectId,
      userId,
      attemptId,
      writerEpoch: epoch,
      capturedGeneration: 7,
    };
    const claims = await Promise.all([left.claim(input), right.claim(input)]);
    expect(claims.map((row) => row.id)).toEqual([attemptId, attemptId]);
    expect(
      (
        await left.stageManifest({
          projectId,
          userId,
          attemptId,
          manifest: revision.manifest,
        })
      ).manifestDigest,
    ).toBe(revision.revision);
    const publications = await Promise.all([
      left.publish({ projectId, userId, attemptId, revision }),
      right.publish({ projectId, userId, attemptId, revision }),
    ]);
    expect(publications.map((result) => result.status)).toEqual([
      "published",
      "published",
    ]);
    expect(
      (await left.inspect(projectId, userId, attemptId))?.manifestDigest,
    ).toBe(revision.revision);
    const [head] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(head).toMatchObject({
      latestSavedSourceRevisionId: attemptId,
      activeSourceAttemptId: null,
    });
    const rows = await db
      .select()
      .from(schema.sourceRevisions)
      .where(eq(schema.sourceRevisions.projectId, projectId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.capturedGeneration).toBe(7);
    await expect(
      left.claim({ ...input, attemptId: newUuidV7(), capturedGeneration: 6 }),
    ).rejects.toThrow();

    const lostAttemptId = newUuidV7();
    await left.claim({
      ...input,
      attemptId: lostAttemptId,
      capturedGeneration: 8,
    });
    await left.stageManifest({
      projectId,
      userId,
      attemptId: lostAttemptId,
      manifest: revision.manifest,
    });
    let loseCommitResponse = true;
    const lostAck = new Proxy(db, {
      get(target, property, receiver) {
        if (property === "transaction")
          return async (callback: Parameters<Database["transaction"]>[0]) => {
            const result = await target.transaction(callback);
            if (loseCommitResponse) {
              loseCommitResponse = false;
              throw new Error("commit response lost");
            }
            return result;
          };
        return Reflect.get(target, property, receiver);
      },
    });
    const reconciled = await new SourceRevisionLedger(lostAck).publish({
      projectId,
      userId,
      attemptId: lostAttemptId,
      revision,
    });
    expect(reconciled.status).toBe("published");
    expect(reconciled.cause).toEqual(new Error("commit response lost"));
    expect((await left.inspect(projectId, userId, lostAttemptId))?.status).toBe(
      "ready",
    );
  });

  it("keeps newer coverage when old writer callbacks or superseded attempts arrive", async () => {
    const ledger = new SourceRevisionLedger(db);
    const oldEpoch = (
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
    )[0]?.sourceWriterEpoch;
    const epoch = await ledger.advanceWriterEpoch(projectId, userId);
    const oldId = newUuidV7();
    await expect(
      ledger.claim({
        projectId,
        userId,
        attemptId: oldId,
        writerEpoch: oldEpoch ?? 0,
        capturedGeneration: 8,
      }),
    ).rejects.toThrow();
    const pendingId = newUuidV7();
    await ledger.claim({
      projectId,
      userId,
      attemptId: pendingId,
      writerEpoch: epoch,
      capturedGeneration: 8,
    });
    await ledger.stageManifest({
      projectId,
      userId,
      attemptId: pendingId,
      manifest: revision.manifest,
    });
    await expect(
      ledger.advanceWriterEpoch(projectId, userId),
    ).rejects.toThrow();
    await expect(
      ledger.reconcileHandoff(projectId, userId, async () => null, false),
    ).rejects.toThrow();
    const loss = await ledger.reconcileHandoff(
      projectId,
      userId,
      async () => null,
      true,
    );
    expect(loss.pendingWorkLost).toBe(true);
    const newerEpoch = loss.writerEpoch;
    const newerId = newUuidV7();
    await ledger.claim({
      projectId,
      userId,
      attemptId: newerId,
      writerEpoch: newerEpoch,
      capturedGeneration: 9,
    });
    await ledger.stageManifest({
      projectId,
      userId,
      attemptId: newerId,
      manifest: revision.manifest,
    });
    expect(
      (
        await ledger.publish({
          projectId,
          userId,
          attemptId: pendingId,
          revision,
        })
      ).status,
    ).toBe("superseded");
    expect(
      (
        await ledger.publish({
          projectId,
          userId,
          attemptId: newerId,
          revision,
        })
      ).status,
    ).toBe("published");
    const [head] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(head).toMatchObject({
      latestSavedSourceRevisionId: newerId,
    });
    expect(
      (await ledger.inspect(projectId, userId, newerId))?.capturedGeneration,
    ).toBe(9);
    const uploadedId = newUuidV7();
    await ledger.claim({
      projectId,
      userId,
      attemptId: uploadedId,
      writerEpoch: newerEpoch,
      capturedGeneration: 10,
    });
    await ledger.stageManifest({
      projectId,
      userId,
      attemptId: uploadedId,
      manifest: revision.manifest,
    });
    const successorEpoch = await ledger.reconcileHandoff(
      projectId,
      userId,
      async (_project, digest) => {
        expect(digest).toBe(revision.revision);
        await db
          .update(schema.projects)
          .set({ updatedAt: new Date() })
          .where(eq(schema.projects.id, projectId));
        return revision;
      },
      true,
    );
    expect(successorEpoch).toEqual({
      writerEpoch: newerEpoch + 1,
      pendingWorkLost: false,
    });
    expect(
      (
        await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
      )[0],
    ).toMatchObject({
      latestSavedSourceRevisionId: uploadedId,
    });
    expect(
      (await ledger.inspect(projectId, userId, uploadedId))?.capturedGeneration,
    ).toBe(10);
  });

  it("serializes a newer claim racing an older publication across connections", async () => {
    const first = new SourceRevisionLedger(db);
    const second = new SourceRevisionLedger(await connect());
    const epoch = await first.advanceWriterEpoch(raceProjectId, userId);
    const olderId = newUuidV7();
    await first.claim({
      projectId: raceProjectId,
      userId,
      attemptId: olderId,
      writerEpoch: epoch,
      capturedGeneration: 1,
    });
    await first.stageManifest({
      projectId: raceProjectId,
      userId,
      attemptId: olderId,
      manifest: revision.manifest,
    });
    const newerId = newUuidV7();
    const next = {
      projectId: raceProjectId,
      userId,
      attemptId: newerId,
      writerEpoch: epoch,
      capturedGeneration: 2,
    };
    const [published, racingClaim] = await Promise.allSettled([
      first.publish({
        projectId: raceProjectId,
        userId,
        attemptId: olderId,
        revision,
      }),
      second.claim(next),
    ]);
    expect(published.status).toBe("fulfilled");
    if (racingClaim.status === "rejected") await second.claim(next);
    await second.stageManifest({
      projectId: raceProjectId,
      userId,
      attemptId: newerId,
      manifest: revision.manifest,
    });
    expect(
      (
        await second.publish({
          projectId: raceProjectId,
          userId,
          attemptId: newerId,
          revision,
        })
      ).status,
    ).toBe("published");
    expect(
      (
        await first.publish({
          projectId: raceProjectId,
          userId,
          attemptId: olderId,
          revision,
        })
      ).status,
    ).toBe("published");
    expect(
      (
        await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, raceProjectId))
      )[0],
    ).toMatchObject({
      latestSavedSourceRevisionId: newerId,
      sourceSaveSequence: 2,
    });
    expect(
      (await first.inspect(raceProjectId, userId, newerId))?.capturedGeneration,
    ).toBe(2);
  });

  it("rejects cross-Project references and incomplete revisions at the database boundary", async () => {
    const ledger = new SourceRevisionLedger(db);
    const head = (
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
    )[0];
    expect(head?.latestSavedSourceRevisionId).toBeTruthy();
    await expect(
      db
        .update(schema.projects)
        .set({ latestSavedSourceRevisionId: head?.latestSavedSourceRevisionId })
        .where(eq(schema.projects.id, otherProjectId)),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.sourceRevisionPins).values({
        id: newUuidV7(),
        projectId: otherProjectId,
        revisionId: head?.latestSavedSourceRevisionId ?? newUuidV7(),
        purpose: "build",
      }),
    ).rejects.toThrow();
    const epoch = await ledger.advanceWriterEpoch(otherProjectId, userId);
    const unfinishedId = newUuidV7();
    await ledger.claim({
      projectId: otherProjectId,
      userId,
      attemptId: unfinishedId,
      writerEpoch: epoch,
      capturedGeneration: 1,
    });
    await expect(
      db
        .update(schema.projects)
        .set({ latestSavedSourceRevisionId: unfinishedId })
        .where(eq(schema.projects.id, otherProjectId)),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.sourceRevisionPins).values({
        id: newUuidV7(),
        projectId: otherProjectId,
        revisionId: unfinishedId,
        purpose: "checkpoint",
      }),
    ).rejects.toThrow();
    await expect(
      ledger.pin(
        otherProjectId,
        userId,
        newUuidV7(),
        unfinishedId,
        "hydration",
      ),
    ).rejects.toThrow();
    await ledger.reconcileHandoff(
      otherProjectId,
      userId,
      async () => null,
      true,
    );
  });

  it("pins exact ready revisions and blocks revoked members from publication", async () => {
    const ledger = new SourceRevisionLedger(db);
    const head = (
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
    )[0];
    const pinId = newUuidV7();
    const pin = await ledger.pin(
      projectId,
      userId,
      pinId,
      head?.latestSavedSourceRevisionId ?? newUuidV7(),
      "checkpoint",
    );
    expect(pin.revisionId).toBe(head?.latestSavedSourceRevisionId);
    await expect(ledger.releasePin(projectId, userId, pinId)).rejects.toThrow();
    const epoch = await ledger.advanceWriterEpoch(projectId, userId);
    const attemptId = newUuidV7();
    await ledger.claim({
      projectId,
      userId,
      attemptId,
      writerEpoch: epoch,
      capturedGeneration: 10,
    });
    await db
      .delete(schema.workspaceMembers)
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, workspaceId),
          eq(schema.workspaceMembers.userId, userId),
        ),
      );
    await expect(
      ledger.publish({ projectId, userId, attemptId, revision }),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    expect(
      (
        await db
          .select()
          .from(schema.sourceRevisions)
          .where(eq(schema.sourceRevisions.id, attemptId))
      )[0]?.status,
    ).toBe("claimed");
    expect(
      (
        await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
      )[0]?.latestSavedSourceRevisionId,
    ).toBe(head?.latestSavedSourceRevisionId);
  });
});
