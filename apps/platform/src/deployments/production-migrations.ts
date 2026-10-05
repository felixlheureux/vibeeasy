import type { ProjectInternalId } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, eq, sql } from "drizzle-orm";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { VibeEasyError } from "../errors.js";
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

  /** Trusted release caller authorizes the deployment before entering this internal domain. */
  async migrate(deploymentId: string): Promise<MigrationReadyDatabase> {
    try {
      return await this.execute(deploymentId);
    } catch (error) {
      if (error instanceof VibeEasyError) throw error;
      throw migrationFailure("migration_persistence_or_outcome_unknown");
    }
  }

  private async execute(deploymentId: string): Promise<MigrationReadyDatabase> {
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
      (input.deployment.sourceSha !== null &&
        input.backup.gitCommitSha !== input.deployment.sourceSha) ||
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
        prior.manifestSha256 !== bundle.sha256)
    )
      throw migrationFailure("migration_provenance_drift");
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
    } catch {
      await this.db
        .update(schema.productionMigrationRuns)
        .set({ status: "blocked" })
        .where(
          and(
            eq(schema.productionMigrationRuns.deploymentId, deploymentId),
            eq(schema.productionMigrationRuns.status, "applying"),
          ),
        );
      throw migrationFailure("migration_admitted_provenance_drift");
    }
    for (const entry of bundle.manifest) known.set(entry.name, entry.sha256);
    let applyRejected = false;
    if (appliedNames.length < bundle.files.length) {
      try {
        await this.executor.apply(providerId, bundle, deadlineMs);
      } catch {
        applyRejected = true;
      }
    }
    // Even exit zero is evidence only: official ledger must prove every file.
    try {
      appliedNames = await inspect();
    } catch {
      await this.db
        .update(schema.productionMigrationRuns)
        .set({ status: "blocked" })
        .where(
          and(
            eq(schema.productionMigrationRuns.deploymentId, deploymentId),
            eq(schema.productionMigrationRuns.status, "applying"),
          ),
        );
      throw migrationFailure("migration_inspection_unknown");
    }
    const ready = appliedNames.length === bundle.files.length;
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
    if (!ready)
      throw migrationFailure(
        applyRejected
          ? "migration_partial_or_unknown"
          : "migration_apply_requires_inspection",
      );
    return { projectId: deployment.projectId as ProjectInternalId };
  }
}
