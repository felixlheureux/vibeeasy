import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { developmentDbSnapshots } from "./development-db-snapshots.js";
import { developmentSourceBackups } from "./development-source-backups.js";
import { projects } from "./projects.js";

export const developmentCheckpointStatus = pgEnum(
  "development_checkpoint_status",
  ["staged", "ready"],
);

/** An immutable source/DB pair. Only a ready row may be the Project's current pointer. */
export const developmentCheckpoints = pgTable(
  "development_checkpoints",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    snapshotId: uuid("snapshot_id").notNull(),
    sourceSha: varchar("source_sha", { length: 40 }),
    sourceBackupId: uuid("source_backup_id"),
    sequence: bigint("sequence", { mode: "number" }).notNull(),
    status: developmentCheckpointStatus("status").notNull().default("staged"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    unique("development_checkpoints_project_id_unique").on(
      table.projectId,
      table.id,
    ),
    unique("development_checkpoints_project_sequence_unique").on(
      table.projectId,
      table.sequence,
    ),
    index("development_checkpoints_project_status_idx").on(
      table.projectId,
      table.status,
    ),
    foreignKey({
      name: "development_checkpoints_project_snapshot_fk",
      columns: [table.projectId, table.snapshotId],
      foreignColumns: [
        developmentDbSnapshots.projectId,
        developmentDbSnapshots.id,
      ],
    }),
    foreignKey({
      name: "development_checkpoints_project_source_backup_fk",
      columns: [table.projectId, table.sourceBackupId],
      foreignColumns: [
        developmentSourceBackups.projectId,
        developmentSourceBackups.id,
      ],
    }),
    check(
      "development_checkpoints_source_identity_check",
      sql`${table.sourceBackupId} IS NOT NULL OR ${table.sourceSha} IS NOT NULL`,
    ),
    check(
      "development_checkpoints_source_sha_check",
      sql`${table.sourceSha} ~ '^[0-9a-f]{40}$'`,
    ),
    check(
      "development_checkpoints_ready_check",
      sql`(${table.status} = 'staged' AND ${table.readyAt} IS NULL) OR (${table.status} = 'ready' AND ${table.readyAt} IS NOT NULL)`,
    ),
  ],
);
