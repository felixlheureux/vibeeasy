import { newUuidV7 } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterEach, expect, inject, it, vi } from "vitest";
import { migrationBundle } from "../../src/deployments/migration-bundle.js";
import {
  productionDatabasePhase,
  productionMigrationPhase,
} from "../../src/deployments/production-phases.js";
import { projectPrivateError, publicError } from "../../src/errors.js";

import { fixture as createFixture } from "./support/production-migration-fixture.js";

const fixtures: Awaited<ReturnType<typeof createFixture>>[] = [];
async function fixture() {
  const f = await createFixture(inject("databaseUrl"));
  fixtures.push(f);
  return f;
}

it.each(["projectId", "checkpointId", "deploymentId"] as const)(
  "phase adapters reject mismatched %s before constructing a provider capability",
  async (field) => {
    const f = await fixture();
    const context = {
      deploymentId: f.deploymentId,
      projectId: f.projectId,
      checkpointId: f.checkpointId,
      [field]: newUuidV7(),
    };
    const database = vi.fn(() => ({ ensure: vi.fn(), inspect: vi.fn() }));
    const migrations = vi.fn(() => ({ migrate: vi.fn(), reconcile: vi.fn() }));
    for (const phase of [
      productionDatabasePhase(f.db, database),
      productionMigrationPhase(f.db, f.deploymentId, migrations),
    ]) {
      await expect(phase.execute(context)).rejects.toMatchObject({
        code: "deployment.failed",
      });
      await expect(phase.reconcile(context)).rejects.toMatchObject({
        code: "deployment.failed",
      });
    }
    expect(database).not.toHaveBeenCalled();
    expect(migrations).not.toHaveBeenCalled();
  },
);

it("refreshes admitted checksum truth when another release completes after initial observation", async () => {
  const f = await fixture();
  const backupId = newUuidV7(),
    checkpointId = newUuidV7(),
    deploymentId = newUuidV7();
  const [checkpoint] = await f.db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  if (!checkpoint) throw new Error("Missing fixture checkpoint");
  await f.db.insert(schema.developmentSourceBackups).values({
    id: backupId,
    projectId: f.projectId,
    providerBackupId: newUuidV7(),
    dir: "/workspace/project",
    sizeBytes: 100,
    sha256: "d".repeat(64),
    format: "tar+zstd/1",
    gitCommitSha: "e".repeat(40),
  });
  await f.db.insert(schema.developmentCheckpoints).values({
    id: checkpointId,
    projectId: f.projectId,
    sourceBackupId: backupId,
    snapshotId: checkpoint.snapshotId,
    sequence: 2,
    status: "ready",
    readyAt: new Date(),
  });
  await f.db.insert(schema.deployments).values({
    id: deploymentId,
    projectId: f.projectId,
    sourceCheckpointId: checkpointId,
  });
  f.setFiles([
    { name: "0001_notes.sql", sql: "CREATE TABLE notes(changed integer);" },
    {
      name: "0002_other.sql",
      sql: "CREATE TABLE other(id integer primary key);",
    },
  ]);
  let entered!: () => void, release!: () => void;
  const observed = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.inspect.mockImplementationOnce(async () => {
    entered();
    await barrier;
    return [];
  });
  const delayed = f
    .service()
    .migrate(deploymentId)
    .then(
      () => null,
      (error) => error,
    );
  await observed;
  try {
    f.setFiles([
      {
        name: "0001_notes.sql",
        sql: "CREATE TABLE notes(id integer primary key, text text);",
      },
      {
        name: "0002_other.sql",
        sql: "CREATE TABLE other(id integer primary key);",
      },
    ]);
    await f.service().migrate(f.deploymentId);
  } finally {
    release();
  }
  expect(await delayed).toMatchObject({ code: "deployment.failed" });
  expect(f.apply).toHaveBeenCalledTimes(1);
  const [run] = await f.db
    .select()
    .from(schema.productionMigrationRuns)
    .where(eq(schema.productionMigrationRuns.deploymentId, deploymentId));
  expect(run?.status).toBe("blocked");
});
afterEach(async () => {
  for (const f of fixtures.splice(0)) await f.cleanup();
});
it("persists exact source/checksum provenance before SQL, proves readiness and converges replay", async () => {
  const f = await fixture();
  f.apply.mockImplementation(async (id, bundle) => {
    expect(id).toBe(f.providerId);
    expect(await f.run()).toMatchObject({
      checkpointId: f.checkpointId,
      status: "applying",
      backupSha256: "b".repeat(64),
      manifest: bundle.manifest,
    });
    f.setLedger(bundle.files.map((file: { name: string }) => file.name));
  });
  await expect(f.service().migrate(f.deploymentId)).resolves.toEqual({
    projectId: f.projectId,
  });
  expect(await f.run()).toMatchObject({
    status: "ready",
    appliedNames: ["0001_notes.sql", "0002_other.sql"],
  });
  await f.service().migrate(f.deploymentId);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(f.read.mock.calls[0]).toEqual([
    expect.objectContaining({ sha256: "b".repeat(64) }),
    "a".repeat(40),
    expect.any(Number),
  ]);
  expect(JSON.stringify(await f.run())).not.toContain("CREATE TABLE");
});
it("uses checkpoint backup SHA for normalized intents without a duplicated deployment SHA", async () => {
  const f = await fixture();
  await f.service().migrate(f.deploymentId);
  expect(await f.run()).toMatchObject({
    status: "ready",
    checkpointId: f.checkpointId,
  });
});
it("inspects a lost successful apply acknowledgement without executing again", async () => {
  const f = await fixture();
  f.apply.mockImplementationOnce(async (_id, bundle) => {
    f.setLedger(bundle.files.map((file: { name: string }) => file.name));
    throw new Error("secret SQL output");
  });
  await f.service().migrate(f.deploymentId);
  await f.service().migrate(f.deploymentId);
  expect(f.apply).toHaveBeenCalledTimes(1);
});
it("retains partial ledger truth and fences retries and other releases after unknown failure", async () => {
  const f = await fixture();
  f.apply.mockImplementationOnce(async () => {
    f.setLedger(["0001_notes.sql"]);
    throw new Error("private provider SQL and token");
  });
  const error = await f
    .service()
    .migrate(f.deploymentId)
    .catch((error) => error);
  expect(error.code).toBe("deployment.failed");
  expect(JSON.stringify(publicError(error))).not.toContain("private provider");
  expect(await f.run()).toMatchObject({
    status: "blocked",
    appliedNames: ["0001_notes.sql"],
    readyAt: null,
  });
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  const another = newUuidV7();
  const nextCheckpointId = newUuidV7();
  const [priorCheckpoint] = await f.db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  if (!priorCheckpoint) throw new Error("Missing checkpoint fixture");
  await f.db.insert(schema.developmentCheckpoints).values({
    ...priorCheckpoint,
    id: nextCheckpointId,
    sequence: priorCheckpoint.sequence + 1,
  });
  await f.db.insert(schema.deployments).values({
    id: another,
    projectId: f.projectId,

    sourceCheckpointId: nextCheckpointId,
  });
  await expect(f.service().migrate(another)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  expect(f.apply).toHaveBeenCalledTimes(1);
});
it("reconciles completed apply after unavailable inspection, without replay", async () => {
  const f = await fixture();
  f.inspect
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error("lost inspection"));
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  expect((await f.run())?.status).toBe("blocked");
  await f.service().migrate(f.deploymentId);
  expect((await f.run())?.status).toBe("ready");
  expect(f.apply).toHaveBeenCalledTimes(1);
});
it("retains distinct lost apply and rejected observer causes with the durable fence", async () => {
  const f = await fixture();
  f.apply.mockRejectedValueOnce(new Error("owned apply reply lost"));
  f.inspect
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error("owned observer unavailable"));
  const error = await f
    .service()
    .migrate(f.deploymentId)
    .catch((error) => error);
  expect(error.code).toBe("deployment.failed");
  const evidence = projectPrivateError(error).evidence;
  expect(evidence.nodes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        message: "owned apply reply lost",
        fields: expect.objectContaining({ phase: "migration.apply" }),
      }),
      expect.objectContaining({
        message: "owned observer unavailable",
        fields: expect.objectContaining({ phase: "migration.observation" }),
      }),
    ]),
  );
  expect(await f.run()).toMatchObject({ status: "blocked", readyAt: null });
  expect(await f.service().reconcile(f.deploymentId)).toBe("unknown");
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  expect(f.apply).toHaveBeenCalledTimes(1);
});
it("permits only the runner admission winner to apply under concurrent duplicate delivery", async () => {
  const f = await fixture();
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.apply.mockImplementation(async (_id, bundle) => {
    entered();
    await barrier;
    f.setLedger(bundle.files.map((file: { name: string }) => file.name));
  });
  const first = f.service().migrate(f.deploymentId);
  await started;
  try {
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
  } finally {
    release();
  }
  await first;
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect((await f.run())?.status).toBe("ready");
});
it.each(["checkpoint", "account", "source"])(
  "rejects %s mismatch before executor contact",
  async (kind) => {
    const f = await fixture();
    if (kind === "checkpoint")
      await f.db
        .update(schema.developmentCheckpoints)
        .set({ status: "staged", readyAt: null })
        .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (kind === "account") f.executor.accountId = "2".repeat(32);
    if (kind === "source")
      f.read.mockRejectedValueOnce(new Error("invalid backup"));
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.apply).not.toHaveBeenCalled();
  },
);
it.each(["checksum", "missing", "foreign", "order"])(
  "rejects %s ledger/source drift without replay",
  async (kind) => {
    const f = await fixture();
    await f.service().migrate(f.deploymentId);
    if (kind === "checksum")
      f.setFiles([
        { name: "0001_notes.sql", sql: "CREATE TABLE changed(id);" },
        {
          name: "0002_other.sql",
          sql: "CREATE TABLE other(id integer primary key);",
        },
      ]);
    if (kind === "missing") f.setFiles([]);
    if (kind === "foreign") f.setLedger(["0001_foreign.sql"]);
    if (kind === "order") f.setLedger(["0002_other.sql", "0001_notes.sql"]);
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
    expect(f.apply).toHaveBeenCalledTimes(1);
  },
);

async function persistUnadmittedRun(f: Awaited<ReturnType<typeof fixture>>) {
  const bundle = migrationBundle(await f.read());
  await f.db.insert(schema.productionMigrationRuns).values({
    deploymentId: f.deploymentId,
    projectId: f.projectId,
    checkpointId: f.checkpointId,
    providerId: f.providerId,
    backupSha256: "b".repeat(64),
    manifestSha256: bundle.sha256,
    manifest: bundle.manifest,
  });
}

it("recovers a committed applying run whose continuation never reached runner admission", async () => {
  const f = await fixture();
  await persistUnadmittedRun(f);
  expect(await f.run()).toMatchObject({ status: "applying", appliedNames: [] });
  expect(f.admit).not.toHaveBeenCalled();
  await f.service().migrate(f.deploymentId);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await f.run()).toMatchObject({ status: "ready" });
});

it("recovers a dispatch rejection before admission without interpreting the transport error as certainty", async () => {
  const f = await fixture();
  f.admit.mockRejectedValueOnce(
    new Error("RPC never delivered in this fixture"),
  );
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  expect(await f.run()).toMatchObject({ status: "blocked", appliedNames: [] });
  expect(f.apply).not.toHaveBeenCalled();
  await f.service().migrate(f.deploymentId);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await f.run()).toMatchObject({ status: "ready" });
});

it("concurrent retries of a persisted unadmitted run reach the same admission fence", async () => {
  const f = await fixture();
  await persistUnadmittedRun(f);
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  f.apply.mockImplementationOnce(async (_id, bundle) => {
    entered();
    await barrier;
    f.setLedger(bundle.files.map((file: { name: string }) => file.name));
  });
  const first = f.service().migrate(f.deploymentId);
  await started;
  try {
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
  } finally {
    release();
  }
  await first;
  expect(f.admit).toHaveBeenCalledTimes(2);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await f.run()).toMatchObject({ status: "ready" });
});

it.each(["checkpoint", "provider", "backup", "manifest", "ledger"])(
  "rejects %s drift on an unadmitted persisted run",
  async (kind) => {
    const f = await fixture();
    await persistUnadmittedRun(f);
    if (kind === "checkpoint") {
      const [checkpoint] = await f.db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
      if (!checkpoint) throw new Error("Missing checkpoint fixture");
      const changed = newUuidV7();
      await f.db
        .insert(schema.developmentCheckpoints)
        .values({ ...checkpoint, id: changed, sequence: 2 });
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ checkpointId: changed })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    }
    if (kind === "provider")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ providerId: newUuidV7() })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "backup")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ backupSha256: "d".repeat(64) })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "manifest")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ manifestSha256: "d".repeat(64) })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "ledger") f.setLedger(["0001_foreign.sql"]);
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
    expect(f.admit).not.toHaveBeenCalled();
    expect(f.apply).not.toHaveBeenCalled();
  },
);

it("revalidates a concurrent insert loser even when neither caller initially observed a run", async () => {
  const f = await fixture();
  let observed = 0,
    release!: () => void,
    both!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    both = resolve;
  });
  const initialInspection = async () => {
    if (++observed === 2) both();
    await barrier;
    return [];
  };
  f.inspect
    .mockImplementationOnce(initialInspection)
    .mockImplementationOnce(initialInspection);
  const results = Promise.allSettled([
    f.service().migrate(f.deploymentId),
    f.service().migrate(f.deploymentId),
  ]);
  await started;
  release();
  expect((await results).every((result) => result.status === "fulfilled")).toBe(
    true,
  );
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await f.run()).toMatchObject({ status: "ready" });
});

it("never replays an admitted apply with an empty ledger, even when later inspection fails", async () => {
  const f = await fixture();
  f.apply.mockRejectedValueOnce(new Error("lost admitted apply outcome"));
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  f.inspect.mockRejectedValueOnce(new Error("ledger unavailable"));
  await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
    code: "deployment.failed",
  });
  expect(f.admit).toHaveBeenCalledTimes(2);
  expect(f.apply).toHaveBeenCalledTimes(1);
  expect(await f.run()).toMatchObject({
    status: "blocked",
    readyAt: null,
    appliedNames: [],
  });
});

it.each([false, true])(
  "inspection proves pre-admission retry safety with persisted run=%s without admitting SQL",
  async (persisted) => {
    const f = await fixture();
    if (persisted) await persistUnadmittedRun(f);
    expect(await f.service().reconcile(f.deploymentId)).toBe("retry_safe");
    expect(f.admit).not.toHaveBeenCalled();
    expect(f.apply).not.toHaveBeenCalled();
    expect((await f.run())?.status).toBe(persisted ? "applying" : undefined);
  },
);

it.each(["complete", "empty", "partial", "unavailable"])(
  "inspection of admitted %s ledger cannot replay SQL",
  async (kind) => {
    const f = await fixture();
    f.apply.mockRejectedValueOnce(new Error("lost admitted response"));
    await expect(f.service().migrate(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
    if (kind === "complete") f.setLedger(["0001_notes.sql", "0002_other.sql"]);
    if (kind === "partial") f.setLedger(["0001_notes.sql"]);
    if (kind === "unavailable")
      f.inspect.mockRejectedValueOnce(new Error("lost ledger"));
    if (kind === "unavailable")
      await expect(f.service().reconcile(f.deploymentId)).rejects.toMatchObject(
        { code: "deployment.failed" },
      );
    else
      expect(await f.service().reconcile(f.deploymentId)).toBe(
        kind === "complete" ? "succeeded" : "unknown",
      );
    expect(f.admit).toHaveBeenCalledTimes(1);
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect((await f.run())?.status).toBe(
      kind === "complete" ? "ready" : "blocked",
    );
  },
);

it.each(["source", "receipt", "ledger", "checksum"])(
  "inspection fails closed on %s drift without modifying provenance",
  async (kind) => {
    const f = await fixture();
    await f.service().migrate(f.deploymentId);
    const prior = await f.run();
    if (kind === "source")
      f.setFiles([
        { name: "0001_notes.sql", sql: "CREATE TABLE other(id integer);" },
      ]);
    if (kind === "receipt")
      f.admission.mockRejectedValueOnce(
        new Error("Conflicting exact runner receipt"),
      );
    if (kind === "ledger") f.setLedger(["0001_foreign.sql"]);
    if (kind === "checksum")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ manifestSha256: "d".repeat(64) })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    await expect(f.service().reconcile(f.deploymentId)).rejects.toMatchObject({
      code: "deployment.failed",
    });
    expect(f.admit).toHaveBeenCalledTimes(1);
    expect(f.apply).toHaveBeenCalledTimes(1);
    expect(await f.run()).toMatchObject({
      status: prior?.status,
      readyAt: prior?.readyAt,
    });
  },
);
