import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { type Database, schema } from "@vibeeasy/db";
import { betterAuth } from "better-auth";
import type { Env } from "./env.js";
import { authOptions } from "./options.js";

export function createAuth(env: Env, db: Database) {
  return betterAuth({
    ...authOptions(env.BETTER_AUTH_URL, env.MCP_RESOURCE_URL),
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
  });
}
