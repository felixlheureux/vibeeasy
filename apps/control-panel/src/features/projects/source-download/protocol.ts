import { z } from "zod";
import { ConversionDiagnosticSchema } from "./diagnostics.js";
export const ConversionResultSchema = z.union([
  z.strictObject({
    blob: z.instanceof(Blob).refine((blob) => blob.type === "application/zip"),
  }),
  z.strictObject({
    code: z.enum([
      "integrity",
      "limit",
      "unsafe_archive",
      "unsupported_archive",
      "invalid_archive",
      "cancelled",
      "unavailable",
    ]),
  }),
  z.strictObject({ diagnostic: ConversionDiagnosticSchema }),
]);
export type ConversionResult = z.infer<typeof ConversionResultSchema>;
