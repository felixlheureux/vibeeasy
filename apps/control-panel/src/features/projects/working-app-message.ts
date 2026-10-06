import { z } from "zod";

// Private browser protocol. Only finite presentation states cross this boundary.
const WorkingAppMessageSchema = z.strictObject({
  source: z.literal("vibeeasy-working-app"),
  version: z.literal(1),
  state: z.enum(["connected", "updating", "reconnecting", "error"]),
});
export type WorkingAppConnection = z.infer<
  typeof WorkingAppMessageSchema
>["state"];

export function workingAppMessage(data: unknown): WorkingAppConnection | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  // Reject extra/oversized objects before schema traversal or error construction.
  let keys = 0;
  for (const key in data) {
    if (++keys > 3 || !["source", "version", "state"].includes(key))
      return null;
  }
  const result = WorkingAppMessageSchema.safeParse(data);
  return result.success ? result.data.state : null;
}
