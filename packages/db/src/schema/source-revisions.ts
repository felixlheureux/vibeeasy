import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  foreignKey,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "./projects.js";

/** One durable save attempt; the ready row is also the immutable revision identity. */
export const sourceRevisions = pgTable(
  "source_revisions",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    writerEpoch: bigint("writer_epoch", { mode: "number" }).notNull(),
    sequence: bigint("sequence", { mode: "number" }).notNull(),
    capturedGeneration: bigint("captured_generation", {
      mode: "number",
    }).notNull(),
    status: text("status", { enum: ["claimed", "ready", "superseded"] })
      .notNull()
      .default("claimed"),
    readyRevisionId: uuid("ready_revision_id"),
    manifestDigest: text("manifest_digest"),
    fileCount: bigint("file_count", { mode: "number" }),
    totalBytes: bigint("total_bytes", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    unique("source_revisions_project_id_unique").on(table.projectId, table.id),
    unique("source_revisions_project_sequence_unique").on(
      table.projectId,
      table.sequence,
    ),
    unique("source_revisions_project_ready_unique").on(
      table.projectId,
      table.readyRevisionId,
    ),
    check(
      "source_revisions_counter_check",
      sql`${table.writerEpoch} > 0 AND ${table.sequence} > 0 AND ${table.capturedGeneration} >= 0`,
    ),
    check(
      "source_revisions_status_check",
      sql`${table.status} IN ('claimed', 'ready', 'superseded')`,
    ),
    check(
      "source_revisions_manifest_check",
      sql`(((${table.manifestDigest} IS NULL AND ${table.fileCount} IS NULL AND ${table.totalBytes} IS NULL) OR (${table.manifestDigest} IS NOT NULL AND ${table.manifestDigest} ~ '^[0-9a-f]{64}$' AND ${table.fileCount} IS NOT NULL AND ${table.fileCount} >= 0 AND ${table.totalBytes} IS NOT NULL AND ${table.totalBytes} >= 0)) AND ((${table.status} = 'ready' AND ${table.readyRevisionId} IS NOT NULL AND ${table.readyRevisionId} = ${table.id} AND ${table.manifestDigest} IS NOT NULL AND ${table.readyAt} IS NOT NULL) OR (${table.status} <> 'ready' AND ${table.readyRevisionId} IS NULL AND ${table.readyAt} IS NULL)))`,
    ),
  ],
);

/** Explicit reference lifetime: release is a deliberate operation, never an expired lease. */
export const sourceRevisionPins = pgTable(
  "source_revision_pins",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    revisionId: uuid("revision_id").notNull(),
    purpose: text("purpose", {
      enum: ["hydration", "build", "download", "checkpoint"],
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "source_revision_pins_project_revision_fk",
      columns: [table.projectId, table.revisionId],
      foreignColumns: [
        sourceRevisions.projectId,
        sourceRevisions.readyRevisionId,
      ],
    }),
    check(
      "source_revision_pins_purpose_check",
      sql`${table.purpose} IN ('hydration', 'build', 'download', 'checkpoint')`,
    ),
  ],
);
