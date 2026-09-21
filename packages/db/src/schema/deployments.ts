import {
  char,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { apps } from "./apps.js";

export const deploymentStatus = pgEnum("deployment_status", [
  "queued",
  "building",
  "deploying",
  "active",
  "failed",
]);

export const deployments = pgTable("deployments", {
  id: uuid("id").primaryKey(),
  appId: uuid("app_id")
    .notNull()
    .references(() => apps.id, { onDelete: "cascade" }),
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
});
