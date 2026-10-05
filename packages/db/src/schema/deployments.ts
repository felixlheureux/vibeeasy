import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  char,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { developmentCheckpoints } from "./development-checkpoints.js";
import { projects } from "./projects.js";

export const deploymentStatus = pgEnum("deployment_status", [
  "queued",
  "building",
  "deploying",
  "succeeded",
  "failed",
  "cancelled",
]);

export const deployments = pgTable(
  "deployments",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    sourceSha: char("source_sha", { length: 40 }).notNull(),
    // Legacy intent remains nullable until Task 92 replaces release admission.
    sourceCheckpointId: uuid("source_checkpoint_id"),
    status: deploymentStatus("status").notNull().default("queued"),
    workerName: text("worker_name"),
    url: text("url"),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "deployments_source_checkpoint_fk",
      columns: [table.projectId, table.sourceCheckpointId],
      foreignColumns: [
        developmentCheckpoints.projectId,
        developmentCheckpoints.id,
      ],
    }),
    unique("deployments_project_id_id_unique").on(table.projectId, table.id),
    index("deployments_project_id_created_at_idx").on(
      table.projectId,
      table.createdAt,
    ),
    check(
      "deployments_source_sha_check",
      sql`${table.sourceSha} ~ '^[0-9a-f]{40}$'`,
    ),
  ],
);
