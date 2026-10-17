import { MAX_PROJECT_DESCRIPTION_LENGTH } from "@vibeeasy/contracts";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { deployments } from "./deployments.js";
import { developmentCheckpoints } from "./development-checkpoints.js";
import { sourceRevisions } from "./source-revisions.js";
import { projectTemplateVersions } from "./templates.js";
import { workspaces } from "./workspaces.js";

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    slug: text("slug").notNull(),
    developmentState: text("development_state", {
      enum: ["not_started", "started"],
    }).default("not_started"),
    databaseEnabled: boolean("database_enabled").notNull(),
    accountsEnabled: boolean("accounts_enabled").notNull().default(false),
    /** Only new admissions may initialize missing native continuity evidence. */
    sourceContinuityBootstrap: boolean("source_continuity_bootstrap")
      .notNull()
      .default(false),
    databaseEnabledAt: timestamp("database_enabled_at", { withTimezone: true }),
    templateVersionId: uuid("template_version_id")
      .notNull()
      .default("01995b6f-0000-7000-8000-000000000004")
      .references(() => projectTemplateVersions.id),
    desiredDeploymentId: uuid("desired_deployment_id"),
    activeDeploymentId: uuid("active_deployment_id"),
    currentDevelopmentCheckpointId: uuid("current_development_checkpoint_id"),
    latestSavedSourceRevisionId: uuid("latest_saved_source_revision_id"),
    activeSourceAttemptId: uuid("active_source_attempt_id"),
    sourceWriterEpoch: bigint("source_writer_epoch", { mode: "number" })
      .notNull()
      .default(0),
    sourceSaveSequence: bigint("source_save_sequence", { mode: "number" })
      .notNull()
      .default(0),
    developmentCheckpointSequence: bigint("development_checkpoint_sequence", {
      mode: "number",
    })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "projects_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(MAX_PROJECT_DESCRIPTION_LENGTH))}`,
    ),
    check(
      "projects_development_state_check",
      sql`${table.developmentState} in ('not_started', 'started')`,
    ),
    uniqueIndex("projects_workspace_slug_unique").on(
      table.workspaceId,
      table.slug,
    ),
    foreignKey({
      name: "projects_desired_deployment_same_project_fk",
      columns: [table.id, table.desiredDeploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    foreignKey({
      name: "projects_active_deployment_same_project_fk",
      columns: [table.id, table.activeDeploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    foreignKey({
      name: "projects_current_checkpoint_same_project_fk",
      columns: [table.id, table.currentDevelopmentCheckpointId],
      foreignColumns: [
        developmentCheckpoints.projectId,
        developmentCheckpoints.id,
      ],
    }),
    foreignKey({
      name: "projects_latest_source_same_project_fk",
      columns: [table.id, table.latestSavedSourceRevisionId],
      foreignColumns: [
        sourceRevisions.projectId,
        sourceRevisions.readyRevisionId,
      ],
    }),
    foreignKey({
      name: "projects_active_source_same_project_fk",
      columns: [table.id, table.activeSourceAttemptId],
      foreignColumns: [sourceRevisions.projectId, sourceRevisions.id],
    }),
    check(
      "projects_source_counters_check",
      sql`${table.sourceWriterEpoch} >= 0 AND ${table.sourceSaveSequence} >= 0`,
    ),
    index("projects_workspace_activity_idx").on(
      table.workspaceId,
      table.lastActivityAt.desc(),
      table.id.desc(),
    ),
  ],
);
