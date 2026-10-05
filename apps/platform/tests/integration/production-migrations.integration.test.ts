import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterEach, expect, inject, it, vi } from "vitest";
import { ProductionMigrationService } from "../../src/deployments/production-migrations.js";
import { publicError } from "../../src/errors.js";

const fixtures: { db: Database; workspaceId: string; projectId: string }[] = [];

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
    sourceSha: "e".repeat(40),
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
async function fixture() {
  const db = createDb(inject("databaseUrl"));
  const workspaceId = newUuidV7(),
    projectId = newUuidV7(),
    checkpointId = newUuidV7(),
    sourceBackupId = newUuidV7(),
    snapshotId = newUuidV7(),
    deploymentId = newUuidV7(),
    providerId = newUuidV7();
  fixtures.push({ db, workspaceId, projectId });
  await db
    .insert(schema.workspaces)
    .values({ id: workspaceId, name: "Migration", slug: workspaceId });
  await db.insert(schema.projects).values({
    id: projectId,
    workspaceId,
    name: "Migration",
    slug: "migration",
  });
  await db.insert(schema.developmentSourceBackups).values({
    id: sourceBackupId,
    projectId,
    providerBackupId: newUuidV7(),
    dir: "/workspace/project",
    sizeBytes: 100,
    sha256: "b".repeat(64),
    format: "tar+zstd/1",
    gitCommitSha: "a".repeat(40),
  });
  await db.insert(schema.developmentDbSnapshots).values({
    id: snapshotId,
    projectId,
    objectKey: snapshotId,
    sizeBytes: 100,
    sha256: "c".repeat(64),
    formatVersion: 1,
    status: "ready",
    readyAt: new Date(),
  });
  await db.insert(schema.developmentCheckpoints).values({
    id: checkpointId,
    projectId,
    sourceBackupId,
    snapshotId,
    sequence: 1,
    status: "ready",
    readyAt: new Date(),
  });
  await db.insert(schema.deployments).values({
    id: deploymentId,
    projectId,
    sourceSha: "a".repeat(40),
    sourceCheckpointId: checkpointId,
  });
  const accountId = "1".repeat(32);
  await db.insert(schema.productionDatabases).values({
    projectId,
    accountId,
    name: `projdb-${"a".repeat(20)}-test`,
    jurisdiction: "none",
    readReplication: "disabled",
    providerId,
    readyAt: new Date(),
  });
  let ledger: string[] = [];
  let files = [
    {
      name: "0001_notes.sql",
      sql: "CREATE TABLE notes(id integer primary key, text text);",
    },
    {
      name: "0002_other.sql",
      sql: "CREATE TABLE other(id integer primary key);",
    },
  ];
  const read = vi.fn(async () => files);
  const inspect = vi.fn(async () => [...ledger]);
  const apply = vi.fn(async (_id, bundle) => {
    ledger = bundle.files.map((file: { name: string }) => file.name);
  });
  const executor = { accountId, inspect, apply };
  const service = () =>
    new ProductionMigrationService(
      db,
      { read },
      executor,
      DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
    );
  const run = async () =>
    (
      await db
        .select()
        .from(schema.productionMigrationRuns)
        .where(eq(schema.productionMigrationRuns.deploymentId, deploymentId))
    )[0];
  return {
    db,
    projectId,
    checkpointId,
    deploymentId,
    providerId,
    sourceBackupId,
    read,
    inspect,
    apply,
    executor,
    service,
    run,
    setLedger: (names: string[]) => {
      ledger = names;
    },
    setFiles: (value: typeof files) => {
      files = value;
    },
  };
}
afterEach(async () => {
  for (const f of fixtures.splice(0)) {
    try {
      await f.db
        .delete(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, f.projectId));
      await f.db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, f.workspaceId));
    } finally {
      await f.db.$client.end();
    }
  }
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
  await f.db.insert(schema.deployments).values({
    id: another,
    projectId: f.projectId,
    sourceSha: "a".repeat(40),
    sourceCheckpointId: f.checkpointId,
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
it("permits only the durable claim winner to apply under concurrent duplicate delivery", async () => {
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
it.each(["sha", "checkpoint", "account", "source"])(
  "rejects %s mismatch before executor contact",
  async (kind) => {
    const f = await fixture();
    if (kind === "sha")
      await f.db
        .update(schema.deployments)
        .set({ sourceSha: "d".repeat(40) })
        .where(eq(schema.deployments.id, f.deploymentId));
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
