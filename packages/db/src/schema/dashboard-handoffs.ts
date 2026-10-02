import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth.js";

/** Short-lived continuation intent; Better Auth still owns the actual session. */
export const dashboardHandoffs = pgTable(
  "dashboard_handoffs",
  {
    id: text("id").primaryKey(),
    browserHash: text("browser_hash").notNull().unique(),
    authBrowserHash: text("auth_browser_hash"),
    audience: text("audience").notNull(),
    returnPath: text("return_path").notNull(),
    expectedUserId: text("expected_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    receiptHash: text("receipt_hash"),
    // SDK token never leaves the Auth service; removed by atomic intent consumption.
    oneTimeToken: text("one_time_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("dashboard_handoffs_expiry_idx").on(table.expiresAt),
    check(
      "dashboard_handoffs_ready",
      sql`(${table.receiptHash} IS NULL AND ${table.oneTimeToken} IS NULL AND ${table.userId} IS NULL) OR (${table.receiptHash} IS NOT NULL AND ${table.oneTimeToken} IS NOT NULL AND ${table.userId} IS NOT NULL AND ${table.authBrowserHash} IS NOT NULL)`,
    ),
  ],
);
