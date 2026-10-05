import { sql } from "drizzle-orm";
import {
  char,
  check,
  foreignKey,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { deployments } from "./deployments.js";
import { developmentCheckpoints } from "./development-checkpoints.js";

/** Immutable provenance plus a non-expiring apply fence. No SQL bodies. */
export const productionMigrationRuns = pgTable(
  "production_migration_runs",
  {
    deploymentId: uuid("deployment_id").primaryKey(),
    projectId: uuid("project_id").notNull(),
    checkpointId: uuid("checkpoint_id").notNull(),
    providerId: uuid("provider_id").notNull(),
    backupSha256: char("backup_sha256", { length: 64 }).notNull(),
    manifestSha256: char("manifest_sha256", { length: 64 }).notNull(),
    manifest: jsonb("manifest")
      .$type<{ name: string; sha256: string; sizeBytes: number }[]>()
      .notNull(),
    status: text("status").notNull().default("applying"),
    appliedNames: jsonb("applied_names")
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      columns: [table.projectId, table.deploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
      name: "production_migration_runs_deployment_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.projectId, table.checkpointId],
      foreignColumns: [
        developmentCheckpoints.projectId,
        developmentCheckpoints.id,
      ],
      name: "production_migration_runs_checkpoint_fk",
    }),
    uniqueIndex("production_migration_runs_project_fence")
      .on(table.projectId)
      .where(sql`${table.status} <> 'ready'`),
    check(
      "production_migration_runs_status_check",
      sql`(${table.status} IN ('applying', 'blocked') AND ${table.readyAt} IS NULL) OR (${table.status} = 'ready' AND ${table.readyAt} IS NOT NULL)`,
    ),
    check(
      "production_migration_runs_digest_check",
      sql`${table.backupSha256} ~ '^[0-9a-f]{64}$' AND ${table.manifestSha256} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);
