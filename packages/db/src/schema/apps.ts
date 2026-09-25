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
import { workspaces } from "./workspaces.js";

export const apps = pgTable(
  "apps",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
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
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("apps_workspace_slug_unique").on(table.workspaceId, table.slug),
    foreignKey({
      name: "apps_active_deployment_same_app_fk",
      columns: [table.id, table.activeDeploymentId],
      foreignColumns: [deployments.appId, deployments.id],
    }),
    index("apps_workspace_active_activity_idx")
      .on(table.workspaceId, table.lastActivityAt.desc(), table.id.desc())
      .where(sql`"archived_at" IS NULL`),
  ],
);
