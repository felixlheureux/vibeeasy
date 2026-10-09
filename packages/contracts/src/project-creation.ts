import * as z from "zod";
import { ProjectNameSchema } from "./projects.js";

export const ProjectCreationTemplateKeySchema = z.enum([
  "app",
  "basic",
  "website",
  "game",
]);
export type ProjectCreationTemplateKey = z.infer<
  typeof ProjectCreationTemplateKeySchema
>;

// Fixed beta presentation bounds; these are public wire bounds, not runtime knobs.
export const ProjectCreationTemplateSchema = z.strictObject({
  key: ProjectCreationTemplateKeySchema,
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(240),
  best_for: z.string().min(1).max(240),
  technical_details: z.string().min(1).max(400),
  database: z.strictObject({
    available: z.literal(true),
    required: z.boolean(),
    default_enabled: z.boolean(),
  }),
  accounts: z.strictObject({
    available: z.boolean(),
    required: z.boolean(),
    default_enabled: z.boolean(),
    public_signup_default: z.enum(["open"]).nullable(),
  }),
  coming_later: z.array(z.literal("Multiplayer")).max(1),
});
export type ProjectCreationTemplate = z.infer<
  typeof ProjectCreationTemplateSchema
>;

export const ProjectCreationCatalogSchema = z.strictObject({
  templates: z.array(ProjectCreationTemplateSchema).max(4),
});
export type ProjectCreationCatalog = z.infer<
  typeof ProjectCreationCatalogSchema
>;

// Shared byte framing ceiling for the dashboard creation mutation.
export const MAX_PROJECT_CREATION_REQUEST_BYTES = 2048;

export const ControlPanelCreateProjectInputSchema = z.strictObject({
  name: ProjectNameSchema,
  template: ProjectCreationTemplateKeySchema,
  database_enabled: z.boolean(),
});
export type ControlPanelCreateProjectInput = z.infer<
  typeof ControlPanelCreateProjectInputSchema
>;
