import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.js";

export const betaAdmissions = pgTable(
  "beta_admissions",
  {
    id: uuid("id").primaryKey(),
    email: text("email"),
    tokenHash: text("token_hash"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    claimedByUserId: text("claimed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    note: text("note"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("beta_admissions_token_hash_unique")
      .on(table.tokenHash)
      .where(sql`${table.tokenHash} IS NOT NULL`),
    index("beta_admissions_email_idx").on(table.email),
    index("beta_admissions_claimed_by_user_id_idx").on(table.claimedByUserId),
    check(
      "beta_admissions_identifier_check",
      sql`${table.email} IS NOT NULL OR ${table.tokenHash} IS NOT NULL`,
    ),
  ],
);
