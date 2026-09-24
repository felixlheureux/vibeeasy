import * as z from "zod";

export const AppIdSchema = z
  .string()
  .startsWith("app_", "App ID must begin with app_")
  .min(5, "App ID is too short");

export const WorkspaceIdSchema = z
  .string()
  .startsWith("wsp_", "Workspace ID must begin with wsp_")
  .min(5, "Workspace ID is too short");

export const AppNameSchema = z
  .string()
  .trim()
  .min(2, "App name must be at least 2 characters")
  .max(80, "App name must be at most 80 characters");

export const IdempotencyKeySchema = z
  .string()
  .min(1, "Idempotency key is required")
  .max(255, "Idempotency key must be at most 255 characters");

export const AppResourceSchema = z.object({
  id: z.string(),
  object: z.literal("app"),
  workspace_id: z.string(),
  name: z.string(),
  slug: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type AppResource = z.infer<typeof AppResourceSchema>;

export const CreateAppInputSchema = z.object({
  workspace_id: WorkspaceIdSchema,
  name: AppNameSchema,
  idempotency_key: IdempotencyKeySchema,
});

export type CreateAppInput = z.infer<typeof CreateAppInputSchema>;

export const ListAppsInputSchema = z.object({
  workspace_id: WorkspaceIdSchema,
});

export type ListAppsInput = z.infer<typeof ListAppsInputSchema>;

export const InspectAppInputSchema = z.object({
  app_id: AppIdSchema,
});

export type InspectAppInput = z.infer<typeof InspectAppInputSchema>;

export const AppsListResultSchema = z.object({
  apps: z.array(AppResourceSchema),
});

export type AppsListResult = z.infer<typeof AppsListResultSchema>;

export const AppsListRestResponseSchema = z.object({
  object: z.literal("list"),
  data: z.array(AppResourceSchema),
  has_more: z.boolean(),
  url: z.string(),
});

export type AppsListRestResponse = z.infer<typeof AppsListRestResponseSchema>;
