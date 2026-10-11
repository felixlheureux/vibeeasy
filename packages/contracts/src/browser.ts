import * as z from "zod";
import { ProjectIdSchema } from "./projects.js";

export const BROWSER_INSPECT_LIMITS = {
  maxCursorLength: 80,
  defaultEvents: 20,
  maxEvents: 50,
  maxElements: 60,
  maxTitleLength: 160,
  maxRoleLength: 32,
  maxNameLength: 120,
  maxEventDetailLength: 32,
} as const;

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

export const BrowserTargetSchema = z
  .discriminatedUnion("by", [
    z
      .object({
        by: z.literal("role"),
        role: z.string().min(1).max(32),
        name: z.string().min(1).max(120),
      })
      .strict(),
    z
      .object({ by: z.literal("label"), value: z.string().min(1).max(120) })
      .strict(),
    z
      .object({ by: z.literal("text"), value: z.string().min(1).max(120) })
      .strict(),
    z
      .object({ by: z.literal("test_id"), value: z.string().min(1).max(120) })
      .strict(),
  ])
  .describe(
    "Exact role/name, label, text or test-ID target; reinspect ambiguity, never guess.",
  );
export const BrowserActionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("click"), target: BrowserTargetSchema }).strict(),
  z
    .object({
      kind: z.literal("fill"),
      target: BrowserTargetSchema,
      value: z.string().max(4096),
    })
    .strict(),
  z
    .object({
      kind: z.literal("press"),
      target: BrowserTargetSchema,
      key: z.enum([
        "Enter",
        "Tab",
        "Escape",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Backspace",
        "Delete",
        "Space",
      ]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("navigate"),
      path: z
        .string()
        .min(1)
        .max(1024)
        .describe(
          "Absolute path within this Project preview origin, e.g. /settings; not an arbitrary URL.",
        ),
    })
    .strict(),
]);
export const BrowserInteractInputSchema = z
  .object({ project_id: ProjectIdSchema, action: BrowserActionSchema })
  .strict();
export const BrowserInteractResultSchema = z.object({
  status: z.literal("applied"),
});
export type BrowserInteractResult = z.infer<typeof BrowserInteractResultSchema>;
export type BrowserAction = z.infer<typeof BrowserActionSchema>;

export const BrowserScreenshotInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    width: z.number().int().min(320).max(1280).default(1280),
    height: z.number().int().min(240).max(720).default(720),
  })
  .strict();
export const BrowserScreenshotResultSchema = z
  .object({
    mime_type: z.literal("image/jpeg"),
    width: z.number().int().min(320).max(1280),
    height: z.number().int().min(240).max(720),
  })
  .strict();
export type BrowserScreenshotInput = z.infer<
  typeof BrowserScreenshotInputSchema
>;

export const BrowserInspectInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    cursor: z
      .string()
      .max(BROWSER_INSPECT_LIMITS.maxCursorLength)
      .optional()
      .describe(
        "Opaque next_cursor from this Project browser; omitted reads recent events. gap signals lost history.",
      ),
    max_events: z
      .number()
      .int()
      .min(1)
      .max(BROWSER_INSPECT_LIMITS.maxEvents)
      .default(BROWSER_INSPECT_LIMITS.defaultEvents),
  })
  .strict();
export const BrowserInspectResultSchema = z
  .object({
    title: z.string().max(BROWSER_INSPECT_LIMITS.maxTitleLength),
    elements: z
      .array(
        z
          .object({
            role: z.string().max(BROWSER_INSPECT_LIMITS.maxRoleLength),
            name: z.string().max(BROWSER_INSPECT_LIMITS.maxNameLength),
          })
          .strict(),
      )
      .max(BROWSER_INSPECT_LIMITS.maxElements),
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
            detail: z.string().max(BROWSER_INSPECT_LIMITS.maxEventDetailLength),
            status: z.number().int().min(400).max(599).optional(),
          })
          .strict(),
      )
      .max(BROWSER_INSPECT_LIMITS.maxEvents),
    next_cursor: z.string().max(BROWSER_INSPECT_LIMITS.maxCursorLength),
    gap: z.boolean(),
    truncated: z.boolean(),
  })
  .strip();

export type BrowserInspectResult = z.infer<typeof BrowserInspectResultSchema>;
