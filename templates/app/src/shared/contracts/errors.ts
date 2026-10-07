import { z } from "zod";

// Codes cross the API boundary; only app-owned wording reaches the UI.
export const ApiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: z.enum([
      "invalid_input",
      "server_error",
      "not_found",
      "unauthenticated",
    ]),
  }),
});
export type ApiErrorCode = z.infer<typeof ApiErrorSchema>["error"]["code"];
