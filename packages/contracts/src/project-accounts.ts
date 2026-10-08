import { z } from "zod";

// Dashboard-only credential framing; no MCP or general account-management surface.
export const MAX_PROJECT_ACCOUNT_REQUEST_BYTES = 4096;
export const ProjectAccountTargetSchema = z.enum(["working", "live"]);
export type ProjectAccountTarget = z.infer<typeof ProjectAccountTargetSchema>;
export const ProjectAccountCreateSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\p{Cc}]+$/u),
  password: z.string().min(8).max(128),
});
export type ProjectAccountCreate = z.infer<typeof ProjectAccountCreateSchema>;
export const ProjectAccountResetSchema = z.strictObject({
  password: ProjectAccountCreateSchema.shape.password,
  expected_version: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER - 1),
});
export type ProjectAccountReset = z.infer<typeof ProjectAccountResetSchema>;
export const ProjectAccountStatusSchema = z.strictObject({
  target: ProjectAccountTargetSchema,
  capability: z.boolean(),
  state: z.enum(["available", "created", "unavailable", "unknown"]),
  reason: z
    .enum([
      "accounts_disabled",
      "database_absent",
      "not_released",
      "not_ready",
      "target_mismatch",
      "application_unavailable",
      "outcome_unknown",
    ])
    .optional(),
  email: z.email().max(254).optional(),
  recovery: z
    .strictObject({
      state: z.enum(["ready", "unknown"]),
      version: z
        .number()
        .int()
        .nonnegative()
        .max(Number.MAX_SAFE_INTEGER)
        .optional(),
    })
    .optional(),
});
export type ProjectAccountStatus = z.infer<typeof ProjectAccountStatusSchema>;
export const ProjectAccountOperationSchema = z.strictObject({
  state: z.enum(["created", "reset", "conflict", "unavailable", "unknown"]),
  status: ProjectAccountStatusSchema,
});
export type ProjectAccountOperation = z.infer<
  typeof ProjectAccountOperationSchema
>;
