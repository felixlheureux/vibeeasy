import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "./projects.js";

/** Completed provider artifacts; insertion does not advance a checkpoint. */
export const developmentSourceBackups = pgTable(
  "development_source_backups",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    providerBackupId: uuid("provider_backup_id").notNull().unique(),
    dir: text("dir").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256: text("sha256").notNull(),
    format: text("format").notNull(),
    gitCommitSha: text("git_commit_sha").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("development_source_backups_project_id_unique").on(
      table.projectId,
      table.id,
    ),
    check(
      "development_source_backups_dir_check",
      sql`${table.dir} = '/workspace/project'`,
    ),
    check(
      "development_source_backups_size_check",
      sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 9007199254740991`,
    ),
    check(
      "development_source_backups_sha256_check",
      sql`${table.sha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "development_source_backups_format_check",
      sql`${table.format} = 'tar+zstd/1'`,
    ),
    check(
      "development_source_backups_git_sha_check",
      sql`${table.gitCommitSha} ~ '^[0-9a-f]{40}$'`,
    ),
  ],
);
