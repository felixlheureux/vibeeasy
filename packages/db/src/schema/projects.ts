import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { deployments } from "./deployments.js";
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
    slug: text("slug").notNull(),
    templateVersionId: uuid("template_version_id")
      .notNull()
      .default("01995b6f-0000-7000-8000-000000000001")
      .references(() => projectTemplateVersions.id),
    activeDeploymentId: uuid("active_deployment_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    workspaceBootstrapClaimedAt: timestamp("workspace_bootstrap_claimed_at", {
      withTimezone: true,
    }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("projects_workspace_slug_unique").on(
      table.workspaceId,
      table.slug,
    ),
    foreignKey({
      name: "projects_active_deployment_same_project_fk",
      columns: [table.id, table.activeDeploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    index("projects_workspace_active_activity_idx")
      .on(table.workspaceId, table.lastActivityAt.desc(), table.id.desc())
      .where(sql`"archived_at" IS NULL`),
  ],
);
