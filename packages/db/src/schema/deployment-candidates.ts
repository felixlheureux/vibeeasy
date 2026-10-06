import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { deploymentBuildArtifacts } from "./deployment-build-artifacts.js";
import { deployments } from "./deployments.js";

/** Publication intent/fence and exact provider ownership survive archive/failure. */
export const deploymentCandidates = pgTable(
  "deployment_candidates",
  {
    deploymentId: uuid("deployment_id")
      .primaryKey()
      .references(() => deploymentBuildArtifacts.deploymentId),
    projectId: uuid("project_id").notNull(),
    accountId: text("account_id").notNull(),
    namespace: text("namespace").notNull(),
    scriptName: text("script_name").notNull(),
    artifactFingerprint: text("artifact_fingerprint").notNull(),
    databaseId: uuid("database_id").notNull(),
    uploadStartedAt: timestamp("upload_started_at", { withTimezone: true }),
    providerTag: text("provider_tag"),
    providerEtag: text("provider_etag"),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.projectId, table.deploymentId],
      foreignColumns: [deployments.projectId, deployments.id],
    }),
    unique("deployment_candidates_identity").on(
      table.accountId,
      table.namespace,
      table.scriptName,
    ),
    check(
      "deployment_candidates_fingerprint",
      sql`${table.artifactFingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "deployment_candidates_ready",
      sql`(${table.readyAt} IS NULL AND ${table.providerTag} IS NULL AND ${table.providerEtag} IS NULL) OR (${table.readyAt} IS NOT NULL AND ${table.uploadStartedAt} IS NOT NULL AND ${table.providerTag} IS NOT NULL AND ${table.providerEtag} IS NOT NULL)`,
    ),
  ],
);
