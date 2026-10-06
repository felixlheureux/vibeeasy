import { z } from "zod";
import { RetrySchema } from "./errors.js";
import { parseDeploymentId, parseProjectId } from "./ids.js";

export const deploymentStatuses = [
  "queued",
  "building",
  "deploying",
  "succeeded",
  "failed",
  "cancelled",
  "superseded",
  "reconciling",
] as const;
export const DeploymentStatusSchema = z.enum(deploymentStatuses);

// Public pagination allocation follows the existing Project list bound.
export const MAX_DEPLOYMENT_HISTORY = 100;
export const DEFAULT_DEPLOYMENT_HISTORY = 20;
export const DeploymentIdSchema = z
  .string()
  .refine((value) => {
    try {
      parseDeploymentId(value);
      return true;
    } catch {
      return false;
    }
  }, "Expected a canonical deployment ID")
  .describe(
    "Deployment ID returned by production.inspect or deployments.list.",
  );
const ProjectSelectorSchema = z.string().refine((value) => {
  try {
    parseProjectId(value);
    return true;
  } catch {
    return false;
  }
}, "Expected a canonical Project ID");
export const publicDeploymentStatuses = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "superseded",
  "cancel_requested",
  "cancelled",
  "reconciling",
] as const;
export const PublicDeploymentStatusSchema = z.enum(publicDeploymentStatuses);
export type PublicDeploymentStatus = z.infer<
  typeof PublicDeploymentStatusSchema
>;
export const deploymentStepKeys = [
  "build",
  "database",
  "migrate",
  "publish",
  "health",
  "activate",
] as const;
export const deploymentStepStatuses = [
  "pending",
  "running",
  "succeeded",
  "failed",
  "reconciling",
  "skipped",
] as const;
export const DeploymentObservationErrorSchema = z.strictObject({
  code: z.literal("deployment.failed"),
  retry: RetrySchema,
});
export const DeploymentStepResourceSchema = z.strictObject({
  key: z.enum(deploymentStepKeys),
  status: z.enum(deploymentStepStatuses),
  started_at: z.iso.datetime().nullable(),
  finished_at: z.iso.datetime().nullable(),
  error: DeploymentObservationErrorSchema.nullable(),
});
export const DeploymentResourceSchema = z.strictObject({
  id: DeploymentIdSchema,
  object: z.literal("deployment"),
  project_id: ProjectSelectorSchema,
  status: PublicDeploymentStatusSchema,
  current: z.boolean(),
  desired: z.boolean(),
  created_at: z.iso.datetime(),
  started_at: z.iso.datetime().nullable(),
  finished_at: z.iso.datetime().nullable(),
  cancel_requested_at: z.iso.datetime().nullable(),
  error: DeploymentObservationErrorSchema.nullable(),
  steps: z
    .array(DeploymentStepResourceSchema)
    .length(deploymentStepKeys.length),
});
export type DeploymentResource = z.infer<typeof DeploymentResourceSchema>;
export const ProductionResourceSchema = z.strictObject({
  object: z.literal("production"),
  project_id: ProjectSelectorSchema,
  // Confirmed business state, never an assertion of live provider health.
  production_url: z.url().max(2048).nullable(),
  current: DeploymentResourceSchema.nullable(),
  desired: DeploymentResourceSchema.nullable(),
  latest: DeploymentResourceSchema.nullable(),
});
export type ProductionResource = z.infer<typeof ProductionResourceSchema>;
export const InspectProductionInputSchema = z.strictObject({
  project_id: ProjectSelectorSchema,
});
export const InspectDeploymentInputSchema = InspectProductionInputSchema.extend(
  { deployment_id: DeploymentIdSchema },
);
export const ListDeploymentsInputSchema = InspectProductionInputSchema.extend({
  cursor: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("Opaque next_cursor; keep project_id unchanged."),
  limit: z.number().int().min(1).max(MAX_DEPLOYMENT_HISTORY).optional(),
});
export type ListDeploymentsInput = z.infer<typeof ListDeploymentsInputSchema>;
export const DeploymentsListResultSchema = z.strictObject({
  deployments: z.array(DeploymentResourceSchema).max(MAX_DEPLOYMENT_HISTORY),
  next_cursor: z.string().max(512).nullable(),
  has_more: z.boolean(),
});
export type DeploymentsListResult = z.infer<typeof DeploymentsListResultSchema>;
// Preserve PostgreSQL microseconds; cursors contain only public identities.
export const DeploymentsCursorSchema = z.strictObject({
  v: z.literal(1),
  project_id: ProjectSelectorSchema,
  created_at: z.iso.datetime({ precision: 6 }),
  id: DeploymentIdSchema,
});
export type DeploymentsCursor = z.infer<typeof DeploymentsCursorSchema>;
export function encodeDeploymentsCursor(cursor: DeploymentsCursor): string {
  return btoa(JSON.stringify(DeploymentsCursorSchema.parse(cursor)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
export function decodeDeploymentsCursor(raw: string): DeploymentsCursor | null {
  if (!raw || raw.length > 512) return null;
  try {
    const result = DeploymentsCursorSchema.safeParse(
      JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/"))),
    );
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
