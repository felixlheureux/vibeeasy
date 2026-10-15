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
  const database = drizzleAdapter(db, { provider: "pg", schema });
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
    database: (
      options: Parameters<typeof database>[0],
    ): ReturnType<typeof database> => {
      const adapter = database(options);
      return {
        ...adapter,
        async findOne(input) {
          try {
            return await adapter.findOne(input);
          } catch (error) {
            // get-session replaces this joined read's error without its cause,
            // for both HTTP and direct API calls. Retain it before that catch.
            if (input.model === "session") {
              try {
                captureFailure(error, { phase: "auth.session_read" });
              } catch {
                /* Capture failure must not replace the database exception. */
              }
            }
            throw error;
          }
        },
      };
    },
  });
}
