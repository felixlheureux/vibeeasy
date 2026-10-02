import * as z from "zod";
import { ProjectIdSchema } from "./projects.js";

export const MAX_OUTLINE_SYMBOLS = 200;
export const MAX_OUTLINE_NAME_LENGTH = 200;
export const CodeSymbolKindSchema = z.enum([
  "file",
  "module",
  "namespace",
  "package",
  "class",
  "method",
  "property",
  "field",
  "constructor",
  "enum",
  "interface",
  "function",
  "variable",
  "constant",
  "string",
  "number",
  "boolean",
  "array",
  "object",
  "key",
  "null",
  "enum_member",
  "struct",
  "event",
  "operator",
  "type_parameter",
  "other",
]);

export const CodeOutlineInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    path: z
      .string()
      .min(1)
      .max(1024)
      .describe("Source path relative to /workspace/project."),
  })
  .strict();

const PositionSchema = z
  .object({ line: z.number().int().min(1), character: z.number().int().min(1) })
  .strict();
const RangeSchema = z
  .object({ start: PositionSchema, end: PositionSchema })
  .strict();
export const CodeOutlineResultSchema = z
  .object({
    path: z.string().min(1),
    symbols: z
      .array(
        z
          .object({
            name: z.string().max(MAX_OUTLINE_NAME_LENGTH),
            kind: CodeSymbolKindSchema,
            container: z.string().max(MAX_OUTLINE_NAME_LENGTH).nullable(),
            range: RangeSchema,
          })
          .strict(),
      )
      .max(MAX_OUTLINE_SYMBOLS),
    truncated: z.boolean(),
  })
  .strict();
export type CodeOutlineResult = z.infer<typeof CodeOutlineResultSchema>;

export const MAX_CODE_LOCATIONS = 200;
export const CodeLocationInputSchema = CodeOutlineInputSchema.extend({
  line: z.number().int().min(1).describe("One-based source line."),
  character: z.number().int().min(1).describe("One-based source character."),
}).strict();
export const CodeLocationSchema = z
  .object({
    path: z.string().min(1).max(1024),
    range: RangeSchema,
  })
  .strict();
export const CodeLocationsResultSchema = z
  .object({
    locations: z.array(CodeLocationSchema).max(MAX_CODE_LOCATIONS),
    truncated: z.boolean(),
    external_omitted: z.number().int().min(0),
  })
  .strict();
export type CodeLocationsResult = z.infer<typeof CodeLocationsResultSchema>;

export const MAX_CODE_DIAGNOSTICS = 200;
export const MAX_CODE_DIAGNOSTIC_MESSAGE = 400;
export const MAX_CODE_DIAGNOSTIC_FILES = 100;
export const CodeDiagnosticsInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    scope: z
      .enum(["changed", "workspace"])
      .default("changed")
      .describe(
        "Changed: tracked changes against HEAD plus untracked source; config changes expand scope. Workspace: all supported source. Bounded, advisory.",
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_CODE_DIAGNOSTICS)
      .default(MAX_CODE_DIAGNOSTICS),
  })
  .strict();
export const CodeDiagnosticsResultSchema = z
  .object({
    scope: z.enum(["changed", "workspace"]),
    source_generation: z.number().int().min(0),
    diagnostics: z
      .array(
        z
          .object({
            path: z.string().min(1).max(1024),
            range: RangeSchema,
            severity: z.enum(["error", "warning", "suggestion"]),
            code: z.number().int().min(0),
            message: z.string().max(MAX_CODE_DIAGNOSTIC_MESSAGE),
          })
          .strict(),
      )
      .max(MAX_CODE_DIAGNOSTICS),
    scanned_files: z.number().int().min(0).max(MAX_CODE_DIAGNOSTIC_FILES),
    truncated: z.boolean(),
  })
  .strict();
export type CodeDiagnosticsResult = z.infer<typeof CodeDiagnosticsResultSchema>;
