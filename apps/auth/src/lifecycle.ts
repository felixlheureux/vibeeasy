import {
  type Database,
  checkUserAdmission,
  consumeBetaAdmission,
  ensureUserWorkspace,
  schema,
  verifyBetaAdmission,
} from "@vibeeasy/db";
import { APIError } from "better-auth";
import { eq } from "drizzle-orm";

export interface AdmissionLifecycleOptions {
  ensureWorkspace?: typeof ensureUserWorkspace;
}

export function createAdmissionLifecycleHooks(
  db: Database,
  options?: AdmissionLifecycleOptions,
) {
  const ensureWorkspace = options?.ensureWorkspace ?? ensureUserWorkspace;

  return {
    user: {
      validateUserInfo: async (data: {
        user: { email?: string; id?: string; [key: string]: unknown };
        source: { action: string; method?: string; [key: string]: unknown };
      }) => {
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
              const code = (err as { code?: string })?.code;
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
          await verifyBetaAdmission(db, { email });
        } catch {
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
          after: async (user: { id: string; email?: string }) => {
            // 1. Consume admission for this user if one exists for their email
            if (user.email) {
              const email = user.email.trim().toLowerCase();
              try {
                const admission = await verifyBetaAdmission(db, { email });
                await consumeBetaAdmission(db, {
                  admissionId: admission.id,
                  userId: user.id,
                });
              } catch {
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
          before: async (session: { userId: string }) => {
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
              const code = (err as { code?: string })?.code;
              if (code === "admission.revoked") {
                throw new APIError("FORBIDDEN", {
                  code: "admission.revoked",
                  message: "Closed-beta admission has been revoked.",
                });
              }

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
                  });
                  await consumeBetaAdmission(db, {
                    admissionId: admission.id,
                    userId,
                  });
                } catch {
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
}
