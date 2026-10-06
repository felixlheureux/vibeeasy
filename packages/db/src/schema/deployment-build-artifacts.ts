import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  foreignKey,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { deployments } from "./deployments.js";
import { developmentCheckpoints } from "./development-checkpoints.js";
import { developmentSourceBackups } from "./development-source-backups.js";
/** Immutable build ownership/provenance; R2 owns the verified artifact bytes. */
export const deploymentBuildArtifacts = pgTable(
  "deployment_build_artifacts",
  {
    deploymentId: uuid("deployment_id").primaryKey(),
    projectId: uuid("project_id").notNull(),
    checkpointId: uuid("checkpoint_id").notNull(),
    sourceBackupId: uuid("source_backup_id").notNull(),
    fingerprint: text("fingerprint").notNull(),
    objectKey: text("object_key").notNull().unique(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    descriptor: jsonb("descriptor").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.projectId, table.deploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.projectId, table.checkpointId],
      foreignColumns: [
        developmentCheckpoints.projectId,
        developmentCheckpoints.id,
      ],
    }),
    foreignKey({
      columns: [table.projectId, table.sourceBackupId],
      foreignColumns: [
        developmentSourceBackups.projectId,
        developmentSourceBackups.id,
      ],
    }),
    check(
      "deployment_build_artifacts_digest",
      sql`${table.fingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "deployment_build_artifacts_size",
      sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 9007199254740991`,
    ),
  ],
);
