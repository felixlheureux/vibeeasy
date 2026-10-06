import {
  deploymentStatuses,
  deploymentStepKeys,
  deploymentStepStatuses,
} from "@vibeeasy/contracts";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { developmentCheckpoints } from "./development-checkpoints.js";
import { projects } from "./projects.js";

export const deploymentStatus = pgEnum("deployment_status", deploymentStatuses);

export const deployments = pgTable(
  "deployments",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references((): AnyPgColumn => projects.id, { onDelete: "cascade" }),
    sourceCheckpointId: uuid("source_checkpoint_id").notNull(),
    status: deploymentStatus("status").notNull().default("queued"),
    workerName: text("worker_name"),
    url: text("url"),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    workflowStartedAt: timestamp("workflow_started_at", { withTimezone: true }),
    cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true }),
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
    uniqueIndex("deployments_one_running_per_project")
      .on(table.projectId)
      .where(sql`${table.status} IN ('building', 'deploying', 'reconciling')`),
    unique("deployments_source_checkpoint_unique").on(table.sourceCheckpointId),
    unique("deployments_project_id_id_unique").on(table.projectId, table.id),
    index("deployments_project_id_created_at_idx").on(
      table.projectId,
      table.createdAt,
    ),
  ],
);

export { deploymentStepKeys };
export const deploymentStepKey = pgEnum(
  "deployment_step_key",
  deploymentStepKeys,
);
export const deploymentStepStatus = pgEnum(
  "deployment_step_status",
  deploymentStepStatuses,
);
export const deploymentSteps = pgTable(
  "deployment_steps",
  {
    deploymentId: uuid("deployment_id")
      .notNull()
      .references(() => deployments.id, { onDelete: "cascade" }),
    key: deploymentStepKey("key").notNull(),
    status: deploymentStepStatus("status").notNull().default("pending"),
    attempt: integer("attempt").notNull().default(0),
    retrySafe: boolean("retry_safe").notNull().default(false),
    restartRequestedAt: timestamp("restart_requested_at", {
      withTimezone: true,
    }),
    restartConfirmedAt: timestamp("restart_confirmed_at", {
      withTimezone: true,
    }),
    errorCode: text("error_code"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.deploymentId, table.key] }),
    check("deployment_steps_attempt_nonnegative", sql`${table.attempt} >= 0`),
    check(
      "deployment_steps_retry_safe_failed",
      sql`NOT ${table.retrySafe} OR ${table.status} = 'failed'`,
    ),
    check(
      "deployment_steps_restart_confirmed_requested",
      sql`${table.restartConfirmedAt} IS NULL OR ${table.restartRequestedAt} IS NOT NULL`,
    ),
  ],
);
