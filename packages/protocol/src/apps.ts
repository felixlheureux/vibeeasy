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
  name: z.string(),
  slug: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  last_activity_at: z.string(),
  archived_at: z.string().nullable().optional(),
});

export type AppResource = z.infer<typeof AppResourceSchema>;

export const AppSummarySchema = AppResourceSchema;
export type AppSummary = AppResource;

export const CreateAppInputSchema = z.object({
  name: AppNameSchema,
  workspace_id: WorkspaceIdSchema.optional(),
  idempotency_key: IdempotencyKeySchema.optional(),
});

export type CreateAppInput = z.infer<typeof CreateAppInputSchema>;

export const ListAppsInputSchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  include_archived: z.boolean().optional(),
});

export type ListAppsInput = z.infer<typeof ListAppsInputSchema>;

export const SearchAppsInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, "Search query is required")
    .max(100, "Search query must be at most 100 characters"),
  cursor: z.string().max(512).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  include_archived: z.boolean().optional(),
});

export type SearchAppsInput = z.infer<typeof SearchAppsInputSchema>;

export const InspectAppInputSchema = z.object({
  app_id: AppIdSchema,
});

export type InspectAppInput = z.infer<typeof InspectAppInputSchema>;

export const AppsListResultSchema = z.object({
  apps: z.array(AppSummarySchema),
  next_cursor: z.string().nullable().optional(),
  has_more: z.boolean(),
});

export type AppsListResult = z.infer<typeof AppsListResultSchema>;

export const AppsListRestResponseSchema = z.object({
  object: z.literal("list"),
  data: z.array(AppSummarySchema),
  next_cursor: z.string().nullable().optional(),
  has_more: z.boolean(),
  url: z.string(),
});

export type AppsListRestResponse = z.infer<typeof AppsListRestResponseSchema>;

export const AppsCursorPayloadSchema = z.object({
  v: z.literal(1),
  w: z.string().uuid(),
  t: z.number().int(),
  id: z.string().uuid(),
  q: z.string().max(100).optional(),
});

export type AppsCursorPayload = z.infer<typeof AppsCursorPayloadSchema>;

export function encodeAppsCursor(payload: AppsCursorPayload): string {
  const json = JSON.stringify(payload);
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeAppsCursor(raw: string): AppsCursorPayload | null {
  if (typeof raw !== "string" || !raw || raw.length > 512) {
    return null;
  }
  try {
    let base64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    const json = atob(base64);
    const parsed = JSON.parse(json);
    const result = AppsCursorPayloadSchema.safeParse(parsed);
    if (!result.success) return null;
    return result.data;
  } catch {
    return null;
  }
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
