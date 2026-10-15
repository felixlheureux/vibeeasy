import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { type Database, schema } from "@vibeeasy/db";
import { APIError, betterAuth } from "better-auth";
import { isAPIError } from "better-auth/api";
import { createAuthFailureCapture } from "./failure-capture.js";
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
  const captureFailure =
    lifecycleOptions?.captureFailure ?? createAuthFailureCapture(env);
  const lifecycle = createAdmissionLifecycleHooks(db, {
    ...lifecycleOptions,
    captureFailure,
  });
  const isProd = env.VIBEEASY_ENVIRONMENT === "production";
  return betterAuth({
    ...authOptions(env.BETTER_AUTH_URL, {
      rateLimitEnabled: overrides?.rateLimitEnabled ?? isProd,
    }),
    ...lifecycle,
    logger: { disabled: true },
    onAPIError: {
      onError: (error) => {
        if (isAPIError(error) && error.statusCode < 500) return;
        captureFailure(error, { phase: "auth.api" });
        // Better Call otherwise prints non-API errors (including SQL/request data).
        // The existing private owner has captured the origin; convert only here.
        throw new APIError("INTERNAL_SERVER_ERROR", {
          code: "auth.unavailable",
          message: "Authentication is unavailable.",
        });
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
  });
}
