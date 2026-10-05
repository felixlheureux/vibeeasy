import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionDatabaseBinding,
} from "../../src/deployments/cloudflare-production-bindings.js";
import { migrationBundle } from "../../src/deployments/migration-bundle.js";
import { ProductionDatabaseBindingResolver } from "../../src/deployments/production-database-binding.js";
import { fixture } from "./support/production-migration-fixture.js";

const metadata = { main_module: "worker.js", compatibility_date: "2026-10-01" };
it("issues exactly one immutable internal binding for exact ready provenance and explicitly replaces/ verifies DB", async () => {
  const f = await fixture(inject("databaseUrl"));
  try {
    await f.service().migrate(f.deploymentId);
    const digest = (await f.run())?.manifestSha256 ?? "";
    const resolver = new ProductionDatabaseBindingResolver(
      f.db,
      f.executor.accountId,
    );
    const cap = await resolver.resolve(
      parseProjectId(formatProjectId(f.projectId)),
      f.deploymentId,
      digest,
    );
    expect(Object.isFrozen(cap)).toBe(true);
    expect(() =>
      cloudflareProductionUploadMetadata(
        { ...cap },
        f.executor.accountId,
        metadata,
      ),
    ).toThrow();
    const upload = cloudflareProductionUploadMetadata(
      cap,
      f.executor.accountId,
      metadata,
    );
    expect(upload).toEqual({
      ...metadata,
      bindings: [{ type: "d1", name: "DB", database_id: f.providerId }],
      keep_bindings: [],
    });
    verifyCloudflareProductionDatabaseBinding(
      cap,
      f.executor.accountId,
      upload,
    );
    for (const input of [
      {
        ...metadata,
        bindings: [{ type: "d1", name: "DB", database_id: newUuidV7() }],
      },
      { ...metadata, bindings: [{ name: "DB", type: "inherit" }] },
      { ...metadata, keep_bindings: ["d1"] },
      { ...metadata, d1_databases: [{ binding: "DB" }] },
    ])
      expect(() =>
        cloudflareProductionUploadMetadata(cap, f.executor.accountId, input),
      ).toThrow();
    expect(() =>
      cloudflareProductionUploadMetadata(cap, "wrong account", metadata),
    ).toThrow();
    for (const bindings of [
      [],
      [{ name: "DB", type: "d1", database_id: newUuidV7() }],
      [...upload.bindings, ...upload.bindings],
      [{ name: "DB", type: "plain_text" }],
      [{ name: "DB", type: "d1", id: f.providerId }],
    ])
      expect(() =>
        verifyCloudflareProductionDatabaseBinding(cap, f.executor.accountId, {
          bindings,
        }),
      ).toThrow();
    expect(() =>
      cloudflareProductionUploadMetadata(
        { ...cap, [Symbol("forged")]: true, resourceId: newUuidV7() },
        f.executor.accountId,
        metadata,
      ),
    ).toThrow();
  } finally {
    await f.cleanup();
  }
});
it.each([
  "missing",
  "project",
  "deployment",
  "manifest",
  "checkpoint",
  "checkpoint_provenance",
  "backup",
  "provider",
  "account",
  "blocked",
  "ledger",
])("refuses %s readiness without provider calls", async (kind) => {
  const f = await fixture(inject("databaseUrl"));
  try {
    await f.service().migrate(f.deploymentId);
    let projectId = parseProjectId(formatProjectId(f.projectId));
    let deploymentId = f.deploymentId;
    let digest = (await f.run())?.manifestSha256 ?? "";
    if (kind === "missing")
      await f.db
        .delete(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, f.projectId));
    if (kind === "project")
      projectId = parseProjectId(formatProjectId(newUuidV7()));
    if (kind === "deployment") deploymentId = newUuidV7();
    if (kind === "manifest") digest = migrationBundle([]).sha256;
    if (kind === "checkpoint")
      await f.db
        .update(schema.developmentCheckpoints)
        .set({ status: "staged", readyAt: null })
        .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (kind === "checkpoint_provenance") {
      const [prior] = await f.db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
      if (!prior) throw new Error("Missing checkpoint");
      const different = newUuidV7();
      await f.db
        .insert(schema.developmentCheckpoints)
        .values({ ...prior, id: different, sequence: prior.sequence + 1 });
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ checkpointId: different })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    }
    if (kind === "backup")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ backupSha256: "e".repeat(64) })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "provider")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ providerId: newUuidV7() })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "blocked")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ status: "blocked", readyAt: null })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    if (kind === "ledger")
      await f.db
        .update(schema.productionMigrationRuns)
        .set({ appliedNames: [] })
        .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    await expect(
      new ProductionDatabaseBindingResolver(
        f.db,
        kind === "account" ? "other" : f.executor.accountId,
      ).resolve(projectId, deploymentId, digest),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    expect(f.apply).toHaveBeenCalledTimes(1);
  } finally {
    await f.cleanup();
  }
});

it("requires a completed run for the exact existing deployment, including an empty manifest", async () => {
  const f = await fixture(inject("databaseUrl"));
  try {
    const resolver = new ProductionDatabaseBindingResolver(
      f.db,
      f.executor.accountId,
    );
    const projectId = parseProjectId(formatProjectId(f.projectId));
    const digest = migrationBundle([]).sha256;
    await expect(
      resolver.resolve(projectId, f.deploymentId, digest),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    f.setFiles([]);
    await f.service().migrate(f.deploymentId);
    await expect(
      resolver.resolve(projectId, f.deploymentId, digest),
    ).resolves.toMatchObject({ resourceId: f.providerId });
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
    await expect(
      resolver.resolve(projectId, another, digest),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    expect(f.apply).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
});
