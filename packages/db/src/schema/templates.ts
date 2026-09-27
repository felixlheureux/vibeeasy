import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const projectTemplates = pgTable("project_templates", {
  key: text("key").primaryKey(),
  activeVersionId: uuid("active_version_id").references(
    (): AnyPgColumn => projectTemplateVersions.id,
  ),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const projectTemplateVersions = pgTable(
  "project_template_versions",
  {
    id: uuid("id").primaryKey(),
    templateKey: text("template_key")
      .notNull()
      .references(() => projectTemplates.key),
    version: text("version").notNull(),
    sourceRepository: text("source_repository").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("project_template_versions_key_version_unique").on(
      table.templateKey,
      table.version,
    ),
  ],
);

// Publication is separate because version source metadata is immutable. A
// version may acquire exactly one verified prepared snapshot.
export const projectTemplatePublications = pgTable(
  "project_template_publications",
  {
    versionId: uuid("version_id")
      .primaryKey()
      .references(() => projectTemplateVersions.id),
    sourceSha: text("source_sha").notNull(),
    runtimeCompatibilityVersion: integer(
      "runtime_compatibility_version",
    ).notNull(),
    backupHandle: jsonb("backup_handle").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "project_template_publications_sha_check",
      sql`${table.sourceSha} ~ '^[0-9a-f]{40}$'`,
    ),
    check(
      "project_template_publications_runtime_check",
      sql`${table.runtimeCompatibilityVersion} > 0`,
    ),
  ],
);
