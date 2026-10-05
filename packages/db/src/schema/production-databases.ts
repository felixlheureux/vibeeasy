import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { projects } from "./projects.js";

/** Persistent resource ownership survives archive and failed releases. */
export const productionDatabases = pgTable(
  "production_databases",
  {
    projectId: uuid("project_id")
      .primaryKey()
      .references(() => projects.id, { onDelete: "restrict" }),
    accountId: text("account_id").notNull(),
    name: text("name").notNull(),
    jurisdiction: text("jurisdiction").notNull(),
    readReplication: text("read_replication").notNull(),
    providerId: uuid("provider_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    unique("production_databases_account_name_unique").on(
      table.accountId,
      table.name,
    ),
    unique("production_databases_account_provider_unique").on(
      table.accountId,
      table.providerId,
    ),
    check(
      "production_databases_account_check",
      sql`${table.accountId} ~ '^[0-9a-f]{32}$'`,
    ),
    check(
      "production_databases_name_check",
      sql`${table.name} ~ '^projdb-[0-9a-hjkmnp-tv-z]{20}-(dev|test|prd)$'`,
    ),
    check(
      "production_databases_config_check",
      sql`${table.jurisdiction} = 'none' AND ${table.readReplication} = 'disabled'`,
    ),
    check(
      "production_databases_ready_check",
      sql`(${table.providerId} IS NULL AND ${table.readyAt} IS NULL) OR (${table.providerId} IS NOT NULL AND ${table.readyAt} IS NOT NULL)`,
    ),
  ],
);
