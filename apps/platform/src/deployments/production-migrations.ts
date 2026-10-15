import type { ProjectInternalId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, sql } from "drizzle-orm";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { enrichError, VibeEasyError } from "../errors.js";
import {
  MIGRATION_LIMITS,
  type MigrationBundle,
  migrationBundle,
} from "./migration-bundle.js";
import { migrationFailure } from "./migration-errors.js";

/** Credential-free, deployment-owned source boundary. */
export interface CheckpointMigrationSource {
  read(
    record: SourceBackupRecord,
    sha: string,
    deadlineMs: number,
  ): Promise<unknown>;
}
/** Trusted official executor, separate from customer build/runtime. */
export interface ProductionMigrationExecutor {
  readonly accountId: string;
  admission(
    providerId: string,
    manifestSha256: string,
    deadlineMs: number,
  ): Promise<"admitted" | "not_admitted">;
  inspect(providerId: string, deadlineMs: number): Promise<string[]>;
  apply(
    providerId: string,
    bundle: MigrationBundle,
    deadlineMs: number,
  ): Promise<"applied" | "already_admitted">;
}
export interface MigrationReadyDatabase {
  projectId: ProjectInternalId;
}

export class ProductionMigrationService {
  constructor(
    private readonly db: Database,
    private readonly source: CheckpointMigrationSource,
    private readonly executor: ProductionMigrationExecutor,
    private readonly timeoutMs: number,
  ) {}

  /** Revalidate exact source/provenance and inspect; never admit provider apply. */
  async reconcile(
    deploymentId: string,
  ): Promise<"succeeded" | "retry_safe" | "unknown"> {
    try {
      const result = await this.execute(deploymentId, true);
      return typeof result === "string" ? result : "succeeded";
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw migrationFailure("migration_persistence_or_outcome_unknown", error);
    }
  }

  /** Trusted release caller authorizes the deployment before entering this internal domain. */
  async migrate(deploymentId: string): Promise<MigrationReadyDatabase> {
    try {
      const result = await this.execute(deploymentId);
      if (typeof result === "string")
        throw migrationFailure("migration_outcome_invalid");
      return result;
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw migrationFailure("migration_persistence_or_outcome_unknown", error);
    }
  }

  private async execute(
    deploymentId: string,
    inspectOnly = false,
  ): Promise<MigrationReadyDatabase | "succeeded" | "retry_safe" | "unknown"> {
    const deadlineMs = Date.now() + this.timeoutMs;
    const [input] = await this.db
      .select({
        deployment: schema.deployments,
        checkpoint: schema.developmentCheckpoints,
        backup: schema.developmentSourceBackups,
        database: schema.productionDatabases,
      })
      .from(schema.deployments)
      .innerJoin(
        schema.developmentCheckpoints,
        and(
          eq(
            schema.developmentCheckpoints.id,
            schema.deployments.sourceCheckpointId,
          ),
          eq(
            schema.developmentCheckpoints.projectId,
            schema.deployments.projectId,
          ),
        ),
      )
      .innerJoin(
        schema.developmentSourceBackups,
        and(
          eq(
            schema.developmentSourceBackups.id,
            schema.developmentCheckpoints.sourceBackupId,
          ),
          eq(
            schema.developmentSourceBackups.projectId,
            schema.deployments.projectId,
          ),
        ),
      )
      .innerJoin(
        schema.productionDatabases,
        eq(schema.productionDatabases.projectId, schema.deployments.projectId),
      )
      .where(eq(schema.deployments.id, deploymentId));
    if (
      input?.checkpoint.status !== "ready" ||
      !input.checkpoint.readyAt ||
      !input.database.readyAt ||
      !input.database.providerId ||
      input.database.accountId !== this.executor.accountId
    )
      throw migrationFailure("migration_source_or_identity_invalid");
    const { deployment, checkpoint, backup, database } = input;
    const providerId = database.providerId;
    if (!providerId) throw migrationFailure("migration_identity_invalid");
    const record = SourceBackupRecordSchema.parse({
      id: backup.providerBackupId,
      dir: backup.dir,
      size: backup.sizeBytes,
      sha256: backup.sha256,
      format: backup.format,
    });
    const bundle = migrationBundle(
      await this.source.read(record, backup.gitCommitSha, deadlineMs),
    );
    const [prior] = await this.db
      .select()
      .from(schema.productionMigrationRuns)
      .where(eq(schema.productionMigrationRuns.deploymentId, deploymentId))
      .limit(1);
    // Bound returned provenance at PostgreSQL, independent of release count.
    const known = new Map<string, string>();
    const loadKnown = async () => {
      const history = await this.db.execute<{
        name: string;
        sha256: string;
        provider_id: string;
      }>(sql`
      SELECT DISTINCT entry->>'name' AS name, entry->>'sha256' AS sha256, provider_id
      FROM production_migration_runs CROSS JOIN LATERAL jsonb_array_elements(manifest) AS entry
      WHERE project_id = ${deployment.projectId}
      LIMIT ${MIGRATION_LIMITS.count + 1}
    `);
      if (history.rows.length > MIGRATION_LIMITS.count)
        throw migrationFailure("migration_history_bounds");
      known.clear();
      for (const entry of history.rows) {
        if (entry.provider_id !== providerId)
          throw migrationFailure("migration_identity_drift");
        if (known.has(entry.name) && known.get(entry.name) !== entry.sha256)
          throw migrationFailure("migration_checksum_drift");
        known.set(entry.name, entry.sha256);
      }
    };
    await loadKnown();
    const inspect = async () => {
      const names = await this.executor.inspect(providerId, deadlineMs);
      if (
        names.length > bundle.manifest.length ||
        names.some(
          (name, index) =>
            name !== bundle.manifest[index]?.name ||
            known.get(name) !== bundle.manifest[index]?.sha256,
        )
      )
        throw migrationFailure("migration_ledger_or_checksum_drift");
      return names;
    };
    // Inspect before admitting new SQL. Unknown/foreign names can never be adopted.
    let appliedNames = await inspect();
    for (const entry of bundle.manifest)
      if (known.has(entry.name) && known.get(entry.name) !== entry.sha256)
        throw migrationFailure("migration_checksum_drift");
    if (
      prior &&
      (prior.providerId !== providerId ||
        prior.checkpointId !== checkpoint.id ||
        prior.backupSha256 !== backup.sha256 ||
        prior.manifestSha256 !== bundle.sha256 ||
        prior.projectId !== deployment.projectId ||
        prior.manifest.length !== bundle.manifest.length ||
        prior.manifest.some(
          (entry, index) =>
            entry.name !== bundle.manifest[index]?.name ||
            entry.sha256 !== bundle.manifest[index]?.sha256,
        ))
    )
      throw migrationFailure("migration_provenance_drift");
    if (inspectOnly) {
      const admission = await this.executor.admission(
        providerId,
        bundle.sha256,
        deadlineMs,
      );
      if (!prior) {
        // No ready provenance may be manufactured from provider ledger alone.
        return admission === "not_admitted" && appliedNames.length === 0
          ? "retry_safe"
          : "unknown";
      }
      if (appliedNames.length === bundle.files.length) {
        const [ready] = await this.db
          .update(schema.productionMigrationRuns)
          .set({
            appliedNames,
            status: "ready",
            readyAt: prior.readyAt ?? new Date(),
          })
          .where(
            and(
              eq(schema.productionMigrationRuns.deploymentId, deploymentId),
              eq(schema.productionMigrationRuns.providerId, providerId),
              eq(schema.productionMigrationRuns.checkpointId, checkpoint.id),
              eq(schema.productionMigrationRuns.backupSha256, backup.sha256),
              eq(schema.productionMigrationRuns.manifestSha256, bundle.sha256),
            ),
          )
          .returning({
            deploymentId: schema.productionMigrationRuns.deploymentId,
          });
        if (!ready) throw migrationFailure("migration_provenance_drift");
        return "succeeded";
      }
      // Partial SQL remains unknown even when no receipt is observed.
      return admission === "not_admitted" &&
        appliedNames.length === 0 &&
        prior.status !== "ready"
        ? "retry_safe"
        : "unknown";
    }
    // The unique non-ready Project fence prevents different releases overlapping.
    // PostgreSQL owns provenance; the deployment runner owns apply admission.
    const [winner] = await this.db
      .insert(schema.productionMigrationRuns)
      .values({
        deploymentId,
        projectId: deployment.projectId,
        checkpointId: checkpoint.id,
        providerId,
        backupSha256: backup.sha256,
        manifestSha256: bundle.sha256,
        manifest: bundle.manifest,
        appliedNames,
      })
      .onConflictDoNothing()
      .returning();
    const [run] = winner
      ? [winner]
      : await this.db
          .select()
          .from(schema.productionMigrationRuns)
          .where(eq(schema.productionMigrationRuns.deploymentId, deploymentId))
          .limit(1);
    if (!run) throw migrationFailure("migration_project_fenced");
    if (
      run.providerId !== providerId ||
      run.checkpointId !== checkpoint.id ||
      run.backupSha256 !== backup.sha256 ||
      run.manifestSha256 !== bundle.sha256
    )
      throw migrationFailure("migration_provenance_drift");
    // Admission can follow another release's completion after our first read.
    // Refresh provenance under the durable fence before executing SQL.
    try {
      await loadKnown();
      appliedNames = await inspect();
    } catch (error) {
      try {
        await this.db
          .update(schema.productionMigrationRuns)
          .set({ status: "blocked" })
          .where(
            and(
              eq(schema.productionMigrationRuns.deploymentId, deploymentId),
              eq(schema.productionMigrationRuns.status, "applying"),
            ),
          );
      } catch (persistence) {
        throw migrationFailure(
          "migration_admitted_provenance_drift",
          new AggregateError(
            [
              error,
              enrichError(persistence, { phase: "migration.persistence" }),
            ],
            "Migration provenance inspection and fence persistence failed",
            { cause: error },
          ),
        );
      }
      throw migrationFailure("migration_admitted_provenance_drift", error);
    }
    for (const entry of bundle.manifest) known.set(entry.name, entry.sha256);
    let applyRejected = false;
    let applyFailure: unknown;
    if (appliedNames.length < bundle.files.length) {
      try {
        await this.executor.apply(providerId, bundle, deadlineMs);
      } catch (error) {
        applyRejected = true;
        applyFailure = enrichError(error, { phase: "migration.apply" });
      }
    }
    // Even exit zero is evidence only: official ledger must prove every file.
    try {
      appliedNames = await inspect();
    } catch (error) {
      const observation = enrichError(error, {
        phase: "migration.observation",
      });
      let cause: unknown = applyRejected
        ? new AggregateError(
            [applyFailure, observation],
            "Migration apply response and independent observation failed",
            { cause: applyFailure },
          )
        : observation;
      try {
        await this.db
          .update(schema.productionMigrationRuns)
          .set({ status: "blocked" })
          .where(
            and(
              eq(schema.productionMigrationRuns.deploymentId, deploymentId),
              eq(schema.productionMigrationRuns.status, "applying"),
            ),
          );
      } catch (persistence) {
        cause = new AggregateError(
          [cause, enrichError(persistence, { phase: "migration.persistence" })],
          "Migration observation and fence persistence failed",
          { cause },
        );
      }
      throw migrationFailure("migration_inspection_unknown", cause);
    }
    const ready = appliedNames.length === bundle.files.length;
    try {
      // A duplicate read cannot downgrade a completed winner.
      await this.db
        .update(schema.productionMigrationRuns)
        .set({
          appliedNames,
          status: ready ? "ready" : "blocked",
          readyAt: ready ? new Date() : null,
        })
        .where(
          and(
            eq(schema.productionMigrationRuns.deploymentId, deploymentId),
            eq(
              schema.productionMigrationRuns.status,
              ready ? "blocked" : "applying",
            ),
          ),
        );
      if (ready)
        await this.db
          .update(schema.productionMigrationRuns)
          .set({ appliedNames, status: "ready", readyAt: new Date() })
          .where(
            and(
              eq(schema.productionMigrationRuns.deploymentId, deploymentId),
              eq(schema.productionMigrationRuns.status, "applying"),
            ),
          );
    } catch (error) {
      const persistence = enrichError(error, {
        phase: "migration.persistence",
      });
      throw migrationFailure(
        "migration_persistence_or_outcome_unknown",
        applyRejected
          ? new AggregateError(
              [applyFailure, persistence],
              "Migration apply response and persistence failed",
              { cause: applyFailure },
            )
          : persistence,
      );
    }
    if (!ready)
      throw migrationFailure(
        applyRejected
          ? "migration_partial_or_unknown"
          : "migration_apply_requires_inspection",
        applyRejected ? applyFailure : undefined,
      );
    return { projectId: deployment.projectId as ProjectInternalId };
  }
}
