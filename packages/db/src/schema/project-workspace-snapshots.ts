import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "./projects.js";

// Revision-keyed acceleration candidates. GitHub's current development branch
// SHA, rather than a mutable database pointer, decides whether one may be restored.
export const projectWorkspaceSnapshots = pgTable(
  "project_workspace_snapshots",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceSha: text("source_sha").notNull(),
    dependencyFingerprint: text("dependency_fingerprint").notNull(),
    runtimeCompatibilityVersion: integer(
      "runtime_compatibility_version",
    ).notNull(),
    backupHandle: jsonb("backup_handle").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("project_workspace_snapshots_project_sha_unique").on(
      table.projectId,
      table.sourceSha,
    ),
    index("project_workspace_snapshots_project_created_idx").on(
      table.projectId,
      table.createdAt.desc(),
    ),
    check(
      "project_workspace_snapshots_sha_check",
      sql`${table.sourceSha} ~ '^[0-9a-f]{40}$'`,
    ),
    check(
      "project_workspace_snapshots_fingerprint_check",
      sql`${table.dependencyFingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "project_workspace_snapshots_runtime_check",
      sql`${table.runtimeCompatibilityVersion} > 0`,
    ),
  ],
);
