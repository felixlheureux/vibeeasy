import * as z from "zod";
import { ProjectIdSchema } from "./projects.js";

export const BrowserOpenInputSchema = z
  .object({ project_id: ProjectIdSchema })
  .strict();
export const BrowserCloseInputSchema = BrowserOpenInputSchema;
export const BrowserOpenResultSchema = z
  .object({ status: z.literal("open") })
  .strict();
export const BrowserCloseResultSchema = z
  .object({ status: z.literal("closed") })
  .strict();

export const BrowserInspectInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    cursor: z.string().max(80).optional(),
    max_events: z.number().int().min(1).max(50).default(20),
  })
  .strict();
export const BrowserInspectResultSchema = z
  .object({
    url: z.string().max(256),
    title: z.string().max(160),
    elements: z
      .array(
        z
          .object({ role: z.string().max(32), name: z.string().max(120) })
          .strict(),
      )
      .max(60),
    elements_truncated: z.boolean(),
    events: z
      .array(
        z
          .object({
            sequence: z.number().int().nonnegative(),
            kind: z.enum([
              "console_warn",
              "console_error",
              "page_error",
              "request_failed",
              "http_error",
              "navigation",
            ]),
            detail: z.string().max(32),
            status: z.number().int().min(400).max(599).optional(),
          })
          .strict(),
      )
      .max(50),
    next_cursor: z.string().max(80),
    gap: z.boolean(),
    truncated: z.boolean(),
  })
  .strict();
