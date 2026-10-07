import * as z from "zod";

export const DEFAULT_PROJECT_TEMPLATE_KEY = "app";

export const ProjectIdSchema = z
  .string()
  .startsWith("prj_", "Project ID must begin with prj_")
  .min(5, "Project ID is too short")
  .describe(
    "Project ID returned by projects tools; not an account, ownership Workspace or runtime ID.",
  );

export const WorkspaceIdSchema = z
  .string()
  .startsWith("wsp_", "Workspace ID must begin with wsp_")
  .min(5, "Workspace ID is too short");

export const ProjectNameSchema = z
  .string()
  .trim()
  .min(2, "Project name must be at least 2 characters")
  .max(80, "Project name must be at most 80 characters");

export const IdempotencyKeySchema = z
  .string()
  .min(1, "Idempotency key is required")
  .max(255, "Idempotency key must be at most 255 characters");

export const ProjectResourceSchema = z.object({
  id: z.string(),
  object: z.literal("project"),
  name: z.string(),
  slug: z.string(),
  database_enabled: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
  last_activity_at: z.string(),
  archived_at: z.string().nullable().optional(),
});

export type ProjectResource = z.infer<typeof ProjectResourceSchema>;

export const ProjectSummarySchema = ProjectResourceSchema;
export type ProjectSummary = ProjectResource;

export const CreateProjectInputSchema = z.strictObject(
  {
    name: ProjectNameSchema,
    template: z
      .string()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .optional()
      .describe("Template key; omitted uses app."),
    idempotency_key: IdempotencyKeySchema.optional().describe(
      "Optional retry compatibility key; no caller-generated key is required.",
    ),
  },
  {
    error:
      "Ownership is automatic. Supply name and optional template/idempotency_key only; omit workspace_id.",
  },
);

export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

export const ListProjectsInputSchema = z.object({
  cursor: z
    .string()
    .max(512)
    .optional()
    .describe(
      "Opaque next_cursor from the previous result; keep filters/query unchanged.",
    ),
  limit: z.number().int().min(1).max(100).optional(),
  include_archived: z
    .boolean()
    .optional()
    .describe("Include archived Projects; omitted excludes them."),
});

export type ListProjectsInput = z.infer<typeof ListProjectsInputSchema>;

export const SearchProjectsInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, "Search query is required")
    .max(100, "Search query must be at most 100 characters"),
  cursor: z
    .string()
    .max(512)
    .optional()
    .describe(
      "Opaque next_cursor from the previous result; keep filters/query unchanged.",
    ),
  limit: z.number().int().min(1).max(100).optional(),
  include_archived: z
    .boolean()
    .optional()
    .describe("Include archived Projects; omitted excludes them."),
});

export type SearchProjectsInput = z.infer<typeof SearchProjectsInputSchema>;

export const InspectProjectInputSchema = z.object({
  project_id: ProjectIdSchema,
});

export type InspectProjectInput = z.infer<typeof InspectProjectInputSchema>;

export const EnableProjectDatabaseInputSchema = z.strictObject({
  project_id: ProjectIdSchema,
});

export type EnableProjectDatabaseInput = z.infer<
  typeof EnableProjectDatabaseInputSchema
>;

export const RenameProjectInputSchema = z.object({
  project_id: ProjectIdSchema,
  name: ProjectNameSchema,
});

export type RenameProjectInput = z.infer<typeof RenameProjectInputSchema>;

export const ArchiveProjectInputSchema = z.object({
  project_id: ProjectIdSchema,
});

export type ArchiveProjectInput = z.infer<typeof ArchiveProjectInputSchema>;

export const ReopenProjectInputSchema = z.object({
  project_id: ProjectIdSchema,
});

export type ReopenProjectInput = z.infer<typeof ReopenProjectInputSchema>;

export const ProjectsListResultSchema = z.object({
  projects: z.array(ProjectSummarySchema),
  next_cursor: z.string().nullable().optional(),
  has_more: z.boolean(),
});

export type ProjectsListResult = z.infer<typeof ProjectsListResultSchema>;

export const ProjectsListRestResponseSchema = z.object({
  object: z.literal("list"),
  data: z.array(ProjectSummarySchema),
  next_cursor: z.string().nullable().optional(),
  has_more: z.boolean(),
  url: z.string(),
});

export type ProjectsListRestResponse = z.infer<
  typeof ProjectsListRestResponseSchema
>;

export const ProjectsCursorPayloadSchema = z.object({
  v: z.literal(1),
  w: z.uuid(),
  t: z.number().int(),
  id: z.uuid(),
  q: z.string().max(100).optional(),
});

export type ProjectsCursorPayload = z.infer<typeof ProjectsCursorPayloadSchema>;

export function encodeProjectsCursor(payload: ProjectsCursorPayload): string {
  const json = JSON.stringify(payload);
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeProjectsCursor(
  raw: string,
): ProjectsCursorPayload | null {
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
    const result = ProjectsCursorPayloadSchema.safeParse(parsed);
    if (!result.success) return null;
    return result.data;
  } catch {
    return null;
  }
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
