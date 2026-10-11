import * as z from "zod";
import { ProjectDescriptionSchema, ProjectNameSchema } from "./projects.js";

export const ProjectCreationTemplateKeySchema = z.enum([
  "app",
  "basic",
  "website",
  "game",
]);
export type ProjectCreationTemplateKey = z.infer<
  typeof ProjectCreationTemplateKeySchema
>;

export const ProjectInclusionSchema = z.enum([
  "included",
  "not_included",
  "unknown",
]);
export type ProjectInclusion = z.infer<typeof ProjectInclusionSchema>;
export const ProjectCatalogInputSchema = z.strictObject({});

// Fixed beta presentation bounds; these are public wire bounds, not runtime knobs.
export const ProjectCreationTemplateSchema = z.strictObject({
  key: ProjectCreationTemplateKeySchema,
  // Optional for older dashboard servers; current producers always supply these.
  inclusion: ProjectInclusionSchema.optional(),
  availability: z
    .strictObject({
      available: z.boolean(),
      reason: z
        .enum([
          "not_included",
          "policy_unknown",
          "required_capability_not_included",
          "required_capability_unknown",
        ])
        .nullable(),
    })
    .optional(),
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(240),
  best_for: z.string().min(1).max(240),
  technical_details: z.string().min(1).max(400),
  database: z.strictObject({
    supported: z.boolean().optional(),
    inclusion: ProjectInclusionSchema.optional(),
    available: z.boolean(),
    required: z.boolean(),
    default_enabled: z.boolean(),
  }),
  accounts: z.strictObject({
    supported: z.boolean().optional(),
    inclusion: ProjectInclusionSchema.optional(),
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

// Allows 2,000 UTF-16 description units even when JSON escaping uses six bytes
// per unit, plus bounded name and framing. Enforced while streaming in both adapters.
export const MAX_PROJECT_CREATION_REQUEST_BYTES = 16384;

export const CreateProjectInputSchema = z.strictObject({
  name: ProjectNameSchema,
  description: ProjectDescriptionSchema.optional(),
  template: ProjectCreationTemplateKeySchema,
  database_enabled: z.boolean(),
});
// Dashboard and MCP share one semantic creation contract.
export const ControlPanelCreateProjectInputSchema = CreateProjectInputSchema;
export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;
export type ControlPanelCreateProjectInput = z.infer<
  typeof ControlPanelCreateProjectInputSchema
>;
