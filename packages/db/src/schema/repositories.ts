import { bigint, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { apps } from "./apps.js";

export const repositories = pgTable("repositories", {
  id: uuid("id").primaryKey(),
  appId: uuid("app_id")
    .notNull()
    .unique()
    .references(() => apps.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("github"),
  fullName: text("full_name").notNull().unique(),
  providerRepositoryNumber: bigint("provider_repository_number", {
    mode: "number",
  }),
  defaultBranch: text("default_branch").notNull().default("main"),
  developmentBranch: text("development_branch")
    .notNull()
    .default("vibeeasy/dev"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
