import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import { sameObject } from "./r2-store.js";
import type {
  DevelopmentDbSnapshotRuntime,
  DevelopmentDbSnapshotStore,
  SnapshotObject,
} from "./types.js";

const FORMAT_VERSION = 1;
type Snapshot = typeof schema.developmentDbSnapshots.$inferSelect;

function unavailable(reason: string): VibeEasyError {
  return new VibeEasyError("workspace.unavailable", {
    cause: new Error(reason),
  });
}

function expectedObject(row: Snapshot): SnapshotObject {
  return {
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    formatVersion: row.formatVersion,
  };
}

/** Internal checkpoint/restore capability; callers hold Project authorization and mutation lease. */
export class DevelopmentDbSnapshotService {
  constructor(
    private readonly db: Database,
    private readonly runtime: DevelopmentDbSnapshotRuntime,
    private readonly store: DevelopmentDbSnapshotStore,
    private readonly quota: Pick<
      QuotaPolicy,
      "snapshots"
    > = DEFAULT_QUOTA_POLICY,
    private readonly config: Pick<
      RuntimeConfig,
      "snapshots"
    > = DEFAULT_RUNTIME_CONFIG,
  ) {}

  private async row(
    projectId: string,
    snapshotId: string,
  ): Promise<Snapshot | undefined> {
    const [row] = await this.db
      .select()
      .from(schema.developmentDbSnapshots)
      .where(
        and(
          eq(schema.developmentDbSnapshots.id, snapshotId),
          eq(schema.developmentDbSnapshots.projectId, projectId),
        ),
      )
      .limit(1);
    return row;
  }

  async create(projectId: string): Promise<Snapshot> {
    const artifact = await this.runtime.exportSql(
      projectId,
      this.quota.snapshots.maxSnapshotBytes,
    );
    try {
      const expected: SnapshotObject = {
        sizeBytes: artifact.sizeBytes,
        sha256: artifact.sha256,
        formatVersion: FORMAT_VERSION,
      };
      if (
        expected.sizeBytes < 1 ||
        expected.sizeBytes > this.quota.snapshots.maxSnapshotBytes ||
        !/^[a-f0-9]{64}$/.test(expected.sha256)
      )
        throw unavailable("snapshot_export_invalid");
      const key = `development-db/v1/${projectId}/${artifact.sha256}.sql`;
      const [inserted] = await this.db
        .insert(schema.developmentDbSnapshots)
        .values({
          id: newUuidV7(),
          projectId,
          objectKey: key,
          sha256: artifact.sha256,
          sizeBytes: artifact.sizeBytes,
          formatVersion: FORMAT_VERSION,
        })
        .onConflictDoNothing()
        .returning();
      const row =
        inserted ??
        (
          await this.db
            .select()
            .from(schema.developmentDbSnapshots)
            .where(
              and(
                eq(schema.developmentDbSnapshots.projectId, projectId),
                eq(schema.developmentDbSnapshots.sha256, artifact.sha256),
                eq(schema.developmentDbSnapshots.formatVersion, FORMAT_VERSION),
              ),
            )
            .limit(1)
        )[0];
      if (!row || row.sizeBytes !== artifact.sizeBytes || row.objectKey !== key)
        throw unavailable("snapshot_metadata_conflict");

      // Unknown put outcomes are inspected at the immutable expected key.
      let actual = await this.store.head(key);
      if (!actual) {
        try {
          await this.store.putIfAbsent(
            key,
            artifact.stream,
            expected,
            this.quota.snapshots.maxSnapshotBytes,
            this.config.snapshots.snapshotTransferTimeoutMs,
          );
        } catch {
          // R2 may have committed before the response was lost. HEAD decides.
        }
        actual = await this.store.head(key);
      } else {
        await artifact.stream.cancel();
      }
      if (!sameObject(actual, expected))
        throw unavailable("snapshot_object_unverified");

      const [ready] = await this.db
        .update(schema.developmentDbSnapshots)
        .set({
          status: "ready",
          readyAt: row.readyAt ?? new Date(),
        })
        .where(
          and(
            eq(schema.developmentDbSnapshots.id, row.id),
            eq(schema.developmentDbSnapshots.projectId, projectId),
          ),
        )
        .returning();
      if (!ready) throw unavailable("snapshot_metadata_finalization_failed");
      return ready;
    } finally {
      await artifact.cleanup();
    }
  }

  async verify(projectId: string, snapshotId: string): Promise<void> {
    const row = await this.row(projectId, snapshotId);
    if (row?.status !== "ready" || row.formatVersion !== FORMAT_VERSION)
      throw unavailable("snapshot_not_ready");
    if (!sameObject(await this.store.head(row.objectKey), expectedObject(row)))
      throw unavailable("snapshot_object_unverified");
  }

  async stageForImport(projectId: string, snapshotId: string) {
    const row = await this.row(projectId, snapshotId);
    if (row?.status !== "ready") throw unavailable("snapshot_not_ready");
    const expected = expectedObject(row);
    if (
      expected.formatVersion !== FORMAT_VERSION ||
      expected.sizeBytes < 1 ||
      expected.sizeBytes > this.quota.snapshots.maxSnapshotBytes
    )
      throw unavailable("snapshot_metadata_invalid");
    const stored = await this.store.get(row.objectKey);
    if (!stored || !sameObject(stored.object, expected)) {
      if (stored) await stored.stream.cancel();
      throw unavailable("snapshot_object_unverified");
    }
    // Sandbox verifies the bytes after the streamed write, before import can see the path.
    return this.runtime.stageVerifiedSql(
      projectId,
      stored.stream,
      expected.sizeBytes,
      expected.sha256,
      this.quota.snapshots.maxSnapshotBytes,
    );
  }
}
