import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import { PUBLIC_SIGNUP_ENABLED } from "../shared/auth-policy";
import { recoveryPlugin } from "./accounts/recovery-plugin";
import * as schema from "./db/schema";
import type { AppBindings } from "./env";

const MIN_AUTH_SECRET_BYTES = 32;

export function createAuth(
  env: AppBindings,
  bootstrapToken?: string,
  recoveryUserId?: string,
) {
  // Fail closed rather than letting Better Auth infer runtime inputs from a host
  // or a broader process environment when the narrow binding contract is absent.
  const origin = new URL(env.VIBEEASY_APP_ORIGIN);
  if (
    origin.origin !== env.VIBEEASY_APP_ORIGIN ||
    !["http:", "https:"].includes(origin.protocol) ||
    !env.BETTER_AUTH_SECRET ||
    new TextEncoder().encode(env.BETTER_AUTH_SECRET).byteLength <
      MIN_AUTH_SECRET_BYTES
  ) {
    throw new Error("Application authentication is not configured.");
  }
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.VIBEEASY_APP_ORIGIN,
    trustedOrigins: [env.VIBEEASY_APP_ORIGIN],
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      provider: "sqlite",
      schema,
    }),
    user: {
      additionalFields: {
        bootstrapClaim: {
          type: "string",
          required: false,
          input: false,
          returned: false,
        },
      },
    },
    databaseHooks: bootstrapToken
      ? {
          user: {
            create: {
              before: async (user) => {
                if (PUBLIC_SIGNUP_ENABLED)
                  throw new Error("First user unavailable.");
                return {
                  data: {
                    ...user,
                    id: bootstrapToken,
                    bootstrapClaim: bootstrapToken,
                  },
                };
              },
              after: async () => {
                await env.DB.prepare(
                  "UPDATE first_user_claim SET completed = 1 WHERE token = ?",
                )
                  .bind(bootstrapToken)
                  .run();
              },
            },
          },
        }
      : undefined,
    emailAndPassword: {
      enabled: true,
      disableSignUp: !PUBLIC_SIGNUP_ENABLED,
      requireEmailVerification: false,
      autoSignIn: true,
    },
    // Pinned fallback joins print raw DB exceptions outside the disabled logger.
    // The supported native relation path keeps failures within our error boundary.
    advanced: {
      // Preview strips platform Better Auth cookies. Application sessions use
      // their own namespace while retaining host-only isolation.
      cookiePrefix: "vibeeasy-app",
      database: { joins: true },
    },
    rateLimit: { enabled: true, storage: "database" },
    plugins: [admin(), recoveryPlugin(recoveryUserId)],
    // Provider failures must not print database details or credential material.
    logger: { disabled: true },
    // Better Call logs non-API exceptions even when Better Auth's logger is off.
    // Propagate them to Hono's fixed error boundary before that fallback logger.
    onAPIError: { throw: true },
    telemetry: { enabled: false },
  });
}
export function getSession(request: Request, env: AppBindings) {
  return createAuth(env).api.getSession({ headers: request.headers });
}
export async function requireUser(request: Request, env: AppBindings) {
  return (await getSession(request, env))?.user ?? null;
}
