import {
  type AnyPgColumn,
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
    // Legacy metadata until Task 221; never used by new Project creation.
    sourceRepository: text("source_repository"),
    sourceRef: text("source_ref"),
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
