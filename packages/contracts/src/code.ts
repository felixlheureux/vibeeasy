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
    path: z.string().min(1).max(1024),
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
  line: z.number().int().min(1),
  character: z.number().int().min(1),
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
