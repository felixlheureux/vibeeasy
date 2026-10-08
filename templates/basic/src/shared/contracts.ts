import { z } from "zod";

export const conversionSchema = z
  .object({
    value: z.number().finite().min(-1_000_000).max(1_000_000),
    from: z.enum(["celsius", "fahrenheit"]),
  })
  .strict();
export const conversionQuerySchema = conversionSchema.extend({
  value: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .transform(Number)
    .pipe(conversionSchema.shape.value),
});
export type Conversion = z.infer<typeof conversionSchema>;

export function convertTemperature({ value, from }: Conversion) {
  return {
    value: from === "celsius" ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9,
    unit: from === "celsius" ? ("fahrenheit" as const) : ("celsius" as const),
  };
}
