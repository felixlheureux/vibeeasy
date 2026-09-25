import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { type Database, schema } from "@vibeeasy/db";
import { betterAuth } from "better-auth";
import type { Env } from "./env.js";
import {
  type AdmissionLifecycleOptions,
  createAdmissionLifecycleHooks,
} from "./lifecycle.js";
import { type AuthOptionsOverrides, authOptions } from "./options.js";

export function createAuth(
  env: Env,
  db: Database,
  lifecycleOptions?: AdmissionLifecycleOptions,
  overrides?: AuthOptionsOverrides,
) {
  const lifecycle = createAdmissionLifecycleHooks(db, lifecycleOptions);
  const isProd = env.VIBEEASY_ENVIRONMENT === "production";
  return betterAuth({
    ...authOptions(env.BETTER_AUTH_URL, env.MCP_RESOURCE_URL, {
      rateLimitEnabled: overrides?.rateLimitEnabled ?? isProd,
    }),
    ...lifecycle,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
  });
}

