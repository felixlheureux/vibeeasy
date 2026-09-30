import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "./projects.js";

export const developmentDbSnapshotStatus = pgEnum(
  "development_db_snapshot_status",
  ["staging", "ready"],
);

/** Immutable logical SQL content; a staging row is also an orphan-cleanup record. */
export const developmentDbSnapshots = pgTable(
  "development_db_snapshots",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull().unique(),
    sha256: text("sha256").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    formatVersion: integer("format_version").notNull(),
    status: developmentDbSnapshotStatus("status").notNull().default("staging"),
    sourceSha: text("source_sha"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    unique("development_db_snapshots_project_content_unique").on(
      table.projectId,
      table.sha256,
      table.formatVersion,
    ),
    unique("development_db_snapshots_project_id_unique").on(
      table.projectId,
      table.id,
    ),
    index("development_db_snapshots_project_status_idx").on(
      table.projectId,
      table.status,
    ),
    check(
      "development_db_snapshots_sha256_check",
      sql`${table.sha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check("development_db_snapshots_size_check", sql`${table.sizeBytes} > 0`),
    check(
      "development_db_snapshots_format_check",
      sql`${table.formatVersion} = 1`,
    ),
    check(
      "development_db_snapshots_ready_check",
      sql`(${table.status} = 'staging' AND ${table.readyAt} IS NULL) OR (${table.status} = 'ready' AND ${table.readyAt} IS NOT NULL)`,
    ),
  ],
);
