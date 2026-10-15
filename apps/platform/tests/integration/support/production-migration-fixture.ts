import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { vi } from "vitest";
import type { MigrationBundle } from "../../../src/deployments/migration-bundle.js";
import { productionD1Name } from "../../../src/deployments/production-database.js";
import { ProductionMigrationService } from "../../../src/deployments/production-migrations.js";

export async function fixture(
  databaseUrl: string,
  options: {
    accountId?: string;
    providerId?: string;
    databaseRequired?: boolean;
  } = {},
) {
  const dbHandle = await createConnectedDatabase(databaseUrl);
  const db = dbHandle.db;
  const workspaceId = newUuidV7(),
    projectId = newUuidV7(),
    checkpointId = newUuidV7(),
    sourceBackupId = newUuidV7(),
    snapshotId = newUuidV7(),
    deploymentId = newUuidV7(),
    providerId = options.providerId ?? newUuidV7();
  const cleanup = async () => {
    await db
      .delete(schema.deploymentActivations)
      .where(eq(schema.deploymentActivations.projectId, projectId));
    await db
      .delete(schema.deploymentCandidates)
      .where(eq(schema.deploymentCandidates.projectId, projectId));
    try {
      await db
        .delete(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, projectId));
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
    } finally {
      await dbHandle.close();
    }
  };
  try {
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Migration", slug: workspaceId });
    await db.insert(schema.projects).values({
      databaseEnabled: true,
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
      snapshotId: options.databaseRequired === false ? null : snapshotId,
      sequence: 1,
      status: "ready",
      readyAt: new Date(),
    });
    await db.insert(schema.deployments).values({
      id: deploymentId,
      projectId,

      sourceCheckpointId: checkpointId,
    });
    const accountId = options.accountId ?? "1".repeat(32);
    if (options.databaseRequired !== false)
      await db.insert(schema.productionDatabases).values({
        projectId,
        accountId,
        name: await productionD1Name(
          parseProjectId(formatProjectId(projectId)),
          "test",
        ),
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
    // Narrow runner substitute. Real receipt durability is proved in workerd.
    const admissions = new Map<
      string,
      { providerId: string; digest: string }
    >();
    const admit = vi.fn(
      async (deployment: string, id: string, bundle: MigrationBundle) => {
        const admission = admissions.get(deployment);
        if (admission) {
          if (admission.providerId !== id || admission.digest !== bundle.sha256)
            throw new Error("Conflicting admission");
          return "already_admitted" as const;
        }
        admissions.set(deployment, { providerId: id, digest: bundle.sha256 });
        await apply(id, bundle);
        return "applied" as const;
      },
    );
    const executor = { accountId, inspect };
    const admission = vi.fn(
      async (deployment: string, id: string, digest: string) => {
        const receipt = admissions.get(deployment);
        if (!receipt) return "not_admitted" as const;
        if (receipt.providerId !== id || receipt.digest !== digest)
          throw new Error("Conflicting admission");
        return "admitted" as const;
      },
    );
    const migrationService = (deployment: string) =>
      new ProductionMigrationService(
        db,
        { read },
        {
          ...executor,
          admission: (id, digest) => admission(deployment, id, digest),
          apply: (id, bundle) => admit(deployment, id, bundle),
        },
        DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
      );
    const service = () => ({
      migrate: (deployment: string) =>
        migrationService(deployment).migrate(deployment),
      reconcile: (deployment: string) =>
        migrationService(deployment).reconcile(deployment),
    });
    const run = async () =>
      (
        await db
          .select()
          .from(schema.productionMigrationRuns)
          .where(eq(schema.productionMigrationRuns.deploymentId, deploymentId))
      )[0];
    return {
      cleanup,
      db,
      workspaceId,
      projectId,
      checkpointId,
      deploymentId,
      providerId,
      sourceBackupId,
      read,
      inspect,
      apply,
      admit,
      executor,
      admission,
      service,
      run,
      setLedger: (names: string[]) => {
        ledger = names;
      },
      setFiles: (value: typeof files) => {
        files = value;
      },
    };
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "Migration fixture setup/cleanup failed",
      );
    }
    throw error;
  }
}
