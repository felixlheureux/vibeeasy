import {
  type Database,
  checkUserAdmission,
  consumeBetaAdmission,
  ensureUserWorkspace,
  schema,
  verifyBetaAdmission,
  VibeEasyDbError,
} from "@vibeeasy/db";
import { ControlPanelSignUpSchema } from "@vibeeasy/contracts";
import { APIError } from "better-auth";
import { eq } from "drizzle-orm";
import type { AuthFailureCapture } from "./failure-capture.js";

// Better Auth 1.7.7 retains extra signup body keys and passes the endpoint
// context to both validation and database hooks. Never persist this field.
type AdmissionRequestContext = { path?: string; body?: unknown } | null;
function invitationToken(
  context?: AdmissionRequestContext,
): string | undefined {
  if (context?.path !== "/sign-up/email") return undefined;
  const body = context.body as Record<string, unknown> | undefined;
  const token = ControlPanelSignUpSchema.shape.invite_token.safeParse(
    body?.invite_token,
  );
  if (!token.success)
    throw new APIError("FORBIDDEN", {
      code: "admission.not_found",
      message: "Closed-beta admission is required.",
    });
  return token.data;
}

export interface AdmissionLifecycleOptions {
  ensureWorkspace?: typeof ensureUserWorkspace;
  captureFailure?: AuthFailureCapture;
}

export function createAdmissionLifecycleHooks(
  db: Database,
  options?: AdmissionLifecycleOptions,
) {
  const ensureWorkspace = options?.ensureWorkspace ?? ensureUserWorkspace;

  const hooks = {
    user: {
      validateUserInfo: async (
        data: {
          user: { email?: string; id?: string; [key: string]: unknown };
          source: { action: string; method?: string; [key: string]: unknown };
        },
        context?: AdmissionRequestContext,
      ) => {
        const email = data.user.email?.trim().toLowerCase();
        if (!email) {
          return {
            error: "admission.not_found",
            errorDescription: "Closed-beta admission is required.",
          };
        }

        // For sign-in (e.g. OAuth provider sign-in where user already exists):
        if (data.source.action === "sign-in") {
          if (data.user.id) {
            try {
              await checkUserAdmission(db, data.user.id);
              return;
            } catch (err: unknown) {
              if (!(err instanceof VibeEasyDbError) || !expectedAdmission(err))
                throw err;
              const code = err.code;
              if (code === "admission.revoked") {
                return {
                  error: "admission.revoked",
                  errorDescription: "Closed-beta admission has been revoked.",
                };
              }
              return {
                error: "admission.not_found",
                errorDescription: "Closed-beta admission is required.",
              };
            }
          }
        }

        // For create-user or link-account:
        try {
          await verifyBetaAdmission(db, {
            email,
            token: invitationToken(context),
          });
        } catch (error) {
          if (!expectedAdmission(error)) throw error;
          // Safe public denial: regardless of whether not found, expired, or already consumed,
          // return admission.not_found to prevent email/admission enumeration
          return {
            error: "admission.not_found",
            errorDescription: "Closed-beta admission is required.",
          };
        }
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (
            user: { id: string; email?: string },
            context?: AdmissionRequestContext,
          ) => {
            // Claim the submitted invitation or existing email admission. The session
            // gate may already have claimed it for this same created user.
            if (user.email) {
              const email = user.email.trim().toLowerCase();
              try {
                const admission = await verifyBetaAdmission(db, {
                  email,
                  token: invitationToken(context),
                  userId: user.id,
                });
                await consumeBetaAdmission(db, {
                  admissionId: admission.id,
                  userId: user.id,
                });
              } catch (error) {
                if (!expectedAdmission(error)) throw error;
                if (
                  context?.path === "/sign-up/email" &&
                  (context.body as Record<string, unknown>)?.invite_token !==
                    undefined
                ) {
                  throw new APIError("FORBIDDEN", {
                    code: "admission.not_found",
                    message: "Closed-beta admission is required.",
                  });
                }
                // If already claimed or not found, proceed to workspace convergence
              }
            }
            // 2. Converge personal workspace
            await ensureWorkspace(db, user.id);
          },
        },
      },
      session: {
        create: {
          before: async (
            session: { userId: string },
            context?: AdmissionRequestContext,
          ) => {
            const userId = session.userId;
            if (!userId) {
              throw new APIError("FORBIDDEN", {
                code: "admission.not_found",
                message: "Closed-beta admission is required.",
              });
            }

            try {
              await checkUserAdmission(db, userId);
            } catch (err: unknown) {
              if (!(err instanceof VibeEasyDbError) || !expectedAdmission(err))
                throw err;
              const code = err.code;
              if (code === "admission.revoked") {
                throw new APIError("FORBIDDEN", {
                  code: "admission.revoked",
                  message: "Closed-beta admission has been revoked.",
                });
              }

              if (code !== "admission.not_found") throw denial(code);

              // Recovery path: if checkUserAdmission failed with admission.not_found,
              // check if user has an unconsumed admission by email that was not claimed yet
              // (e.g. if user.create.after had failed before consuming admission).
              const [userRecord] = await db
                .select({ email: schema.user.email })
                .from(schema.user)
                .where(eq(schema.user.id, userId))
                .limit(1);

              if (userRecord?.email) {
                try {
                  const admission = await verifyBetaAdmission(db, {
                    email: userRecord.email,
                    token: invitationToken(context),
                  });
                  await consumeBetaAdmission(db, {
                    admissionId: admission.id,
                    userId,
                  });
                } catch (error) {
                  if (!expectedAdmission(error)) throw error;
                  throw new APIError("FORBIDDEN", {
                    code: "admission.not_found",
                    message: "Closed-beta admission is required.",
                  });
                }
              } else {
                throw new APIError("FORBIDDEN", {
                  code: "admission.not_found",
                  message: "Closed-beta admission is required.",
                });
              }
            }
          },
          after: async (session: { userId: string }) => {
            // Guarantee personal workspace convergence (handles recovery if user.create.after failed)
            await ensureWorkspace(db, session.userId);
          },
        },
      },
    },
  };
  const observe =
    <Args extends unknown[], Result>(
      phase: string,
      action: (...args: Args) => Promise<Result>,
    ) =>
    async (...args: Args): Promise<Result> => {
      try {
        return await action(...args);
      } catch (error) {
        const context = args[1] as AdmissionRequestContext | undefined;
        const body = context?.body as Record<string, unknown> | undefined;
        const secrets = [
          body?.password,
          body?.invite_token,
          body?.email,
        ].filter((value): value is string => typeof value === "string");
        try {
          options?.captureFailure?.(error, { phase }, secrets);
        } catch {
          /* Preserve the initiating admission failure. */
        }
        throw error;
      }
    };
  hooks.user.validateUserInfo = observe(
    "admission.validation",
    hooks.user.validateUserInfo,
  );
  hooks.databaseHooks.user.create.after = observe(
    "admission.user_after",
    hooks.databaseHooks.user.create.after,
  );
  hooks.databaseHooks.session.create.before = observe(
    "admission.session_before",
    hooks.databaseHooks.session.create.before,
  );
  hooks.databaseHooks.session.create.after = observe(
    "admission.session_after",
    hooks.databaseHooks.session.create.after,
  );
  return hooks;
}

function expectedAdmission(error: unknown): boolean {
  return (
    (error instanceof VibeEasyDbError &&
      [
        "admission.not_found",
        "admission.revoked",
        "admission.expired",
        "admission.already_consumed",
      ].includes(error.code)) ||
    (error instanceof APIError && error.statusCode === 403)
  );
}
function denial(code: string) {
  return new APIError("FORBIDDEN", {
    code: code === "admission.revoked" ? code : "admission.not_found",
    message: "Closed-beta admission is required.",
  });
}
