import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  char,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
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
    status: deploymentStatus("status").notNull().default("queued"),
    workflowInstanceId: text("workflow_instance_id"),
    workerName: text("worker_name"),
    url: text("url"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    unique("deployments_project_id_id_unique").on(table.projectId, table.id),
    index("deployments_project_id_created_at_idx").on(
      table.projectId,
      table.createdAt,
    ),
    uniqueIndex("deployments_workflow_instance_id_unique")
      .on(table.workflowInstanceId)
      .where(sql`${table.workflowInstanceId} IS NOT NULL`),
    check(
      "deployments_source_sha_check",
      sql`${table.sourceSha} ~ '^[0-9a-f]{40}$'`,
    ),
  ],
);
