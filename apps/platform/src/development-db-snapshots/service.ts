import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  type QuotaPolicy,
  type RuntimeConfig,
} from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import type { DatabaseScope } from "../database-scope.js";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "../ide/operation-deadline.js";
import { sameObject } from "./r2-store.js";
import type {
  DevelopmentDbSnapshotRuntime,
  DevelopmentDbSnapshotStore,
  SnapshotObject,
} from "./types.js";

const FORMAT_VERSION = 1;
const SNAPSHOT_RECONCILIATION_HEADROOM_MS = 5_000;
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
    private readonly database: Database | DatabaseScope,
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

  private sql<T>(action: (db: Database) => Promise<T>): Promise<T> {
    return typeof this.database === "function"
      ? this.database(action)
      : action(this.database);
  }

  private async row(
    projectId: string,
    snapshotId: string,
  ): Promise<Snapshot | undefined> {
    const [row] = await this.sql((db) =>
      db
        .select()
        .from(schema.developmentDbSnapshots)
        .where(
          and(
            eq(schema.developmentDbSnapshots.id, snapshotId),
            eq(schema.developmentDbSnapshots.projectId, projectId),
          ),
        )
        .limit(1),
    );
    return row;
  }

  async create(
    projectId: string,
    deadline?: IOperationDeadline,
  ): Promise<Snapshot> {
    deadline?.ensureHeadroom();
    const artifact = await this.runtime.exportSql(
      projectId,
      this.quota.snapshots.maxSnapshotBytes,
      deadline,
    );
    let primaryFailure: unknown;
    const cleanupPreservingFailure = async () => {
      try {
        await artifact.cleanup();
      } catch (cleanupError) {
        if (!primaryFailure) throw cleanupError;
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new AggregateError(
            [primaryFailure, cleanupError],
            "snapshot_cleanup_failed",
          ),
        });
      }
    };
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
      deadline?.ensureHeadroom();
      const row = await this.sql(async (db) => {
        const [inserted] = await db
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
            await db
              .select()
              .from(schema.developmentDbSnapshots)
              .where(
                and(
                  eq(schema.developmentDbSnapshots.projectId, projectId),
                  eq(schema.developmentDbSnapshots.sha256, artifact.sha256),
                  eq(
                    schema.developmentDbSnapshots.formatVersion,
                    FORMAT_VERSION,
                  ),
                ),
              )
              .limit(1)
          )[0];
        return row;
      });
      if (!row || row.sizeBytes !== artifact.sizeBytes || row.objectKey !== key)
        throw unavailable("snapshot_metadata_conflict");

      // Unknown put outcomes are inspected at the immutable expected key.
      deadline?.ensureHeadroom();
      let actual = await this.store.head(key);
      if (!actual) {
        let uploadFailure: unknown;
        try {
          deadline?.ensureHeadroom(SNAPSHOT_RECONCILIATION_HEADROOM_MS + 1);
          await this.store.putIfAbsent(
            key,
            artifact.stream,
            expected,
            this.quota.snapshots.maxSnapshotBytes,
            Math.min(
              this.config.snapshots.snapshotTransferTimeoutMs,
              deadline
                ? deadline.remainingMs() - SNAPSHOT_RECONCILIATION_HEADROOM_MS
                : Number.POSITIVE_INFINITY,
            ),
          );
        } catch (error) {
          uploadFailure = error;
          // R2 may have committed before the response was lost. HEAD decides.
        }
        try {
          actual = await this.store.head(key);
        } catch (error) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: uploadFailure
              ? new AggregateError(
                  [uploadFailure, error],
                  "snapshot_upload_reconciliation_failed",
                )
              : error,
          });
        }
        if (!sameObject(actual, expected) && uploadFailure)
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: uploadFailure,
          });
      } else {
        await artifact.stream.cancel();
      }
      if (!sameObject(actual, expected))
        throw unavailable("snapshot_object_unverified");

      deadline?.ensureHeadroom();
      const [ready] = await this.sql((db) =>
        db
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
          .returning(),
      );
      if (!ready) throw unavailable("snapshot_metadata_finalization_failed");
      return ready;
    } catch (error) {
      primaryFailure = error;
      throw error;
    } finally {
      await cleanupPreservingFailure();
    }
  }

  async verify(
    projectId: string,
    snapshotId: string,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    deadline?.ensureHeadroom();
    const row = await this.row(projectId, snapshotId);
    if (row?.status !== "ready" || row.formatVersion !== FORMAT_VERSION)
      throw unavailable("snapshot_not_ready");
    deadline?.ensureHeadroom();
    if (!sameObject(await this.store.head(row.objectKey), expectedObject(row)))
      throw unavailable("snapshot_object_unverified");
  }

  async stageForImport(
    projectId: string,
    snapshotId: string,
    deadline?: IOperationDeadline,
  ) {
    deadline?.ensureHeadroom();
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
      deadline,
    );
  }
}
