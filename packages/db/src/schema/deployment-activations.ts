import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { deploymentCandidates } from "./deployment-candidates.js";
import { deployments } from "./deployments.js";

/** Durable external route admission; retained until exact serving truth is confirmed. */
export const deploymentActivations = pgTable(
  "deployment_activations",
  {
    deploymentId: uuid("deployment_id")
      .primaryKey()
      .references(() => deploymentCandidates.deploymentId),
    projectId: uuid("project_id").notNull(),
    previousDeploymentId: uuid("previous_deployment_id"),
    expectedEtag: text("expected_etag"),
    generation: bigint("generation", { mode: "number" }).notNull(),
    appliedEtag: text("applied_etag"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.projectId, table.deploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    foreignKey({
      columns: [table.projectId, table.previousDeploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    uniqueIndex("deployment_activations_one_unconfirmed")
      .on(table.projectId)
      .where(sql`${table.confirmedAt} IS NULL`),
    uniqueIndex("deployment_activations_generation").on(
      table.projectId,
      table.generation,
    ),
    check(
      "deployment_activations_generation_valid",
      sql`${table.generation} > 0 AND ${table.generation} <= 9007199254740991`,
    ),
    check(
      "deployment_activations_previous",
      sql`(${table.previousDeploymentId} IS NULL) = (${table.expectedEtag} IS NULL)`,
    ),
    check(
      "deployment_activations_applied",
      sql`(${table.appliedAt} IS NULL) = (${table.appliedEtag} IS NULL)`,
    ),
    check(
      "deployment_activations_confirmed",
      sql`${table.confirmedAt} IS NULL OR ${table.appliedAt} IS NOT NULL`,
    ),
  ],
);
