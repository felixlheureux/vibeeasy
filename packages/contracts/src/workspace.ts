import * as z from "zod";
import { PublicDeploymentStatusSchema } from "./deployments.js";
import { parseId } from "./ids.js";
import { ProjectIdSchema } from "./projects.js";

export const DEFAULT_READ_LINES = 500;
export const MAX_READ_LINES = 2000;
// Public wire budgets for one shallow directory view, including JSON overhead.
export const MAX_LIST_ENTRIES = 200;
export const MAX_LIST_BYTES = 32 * 1024;

export const MAX_FILE_BYTES = 1024 * 1024; // 1 MB

export const WorkspaceStatusSchema = z.enum(["ready", "cold", "stopped"]);
export type WorkspaceStatus = z.infer<typeof WorkspaceStatusSchema>;

export const WorkspaceStatusInputSchema = z.object({
  project_id: ProjectIdSchema,
});
export type WorkspaceStatusInput = z.infer<typeof WorkspaceStatusInputSchema>;

export const DevelopmentProcessSchema = z.object({
  status: z.enum(["running", "not_running", "unknown"]),
});
export const PreviewReadinessSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), reason: z.literal("none") }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.enum([
      "workspace_not_ready",
      "development_process_not_running",
      "preview_route_unavailable",
      "application_unavailable",
    ]),
  }),
  z.object({
    status: z.literal("unknown"),
    reason: z.literal("observation_failed"),
  }),
]);
export type PreviewReadiness = z.infer<typeof PreviewReadinessSchema>;

export const PreviewStartEligibilitySchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), reason: z.literal("none") }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.literal("workspace_not_ready"),
  }),
  z.object({
    status: z.literal("unknown"),
    reason: z.literal("observation_failed"),
  }),
]);
export type PreviewStartEligibility = z.infer<
  typeof PreviewStartEligibilitySchema
>;

// Optional for consumers connecting to older servers. Current producers always
// return all layers; absence never establishes preview availability.
const readinessFields = {
  development_process: DevelopmentProcessSchema.optional(),
  preview: PreviewReadinessSchema.optional(),
  preview_start: PreviewStartEligibilitySchema.optional(),
};

export const WorkspaceStateSchema = z.object({
  ...readinessFields,
  workspace: z.object({
    status: WorkspaceStatusSchema,
  }),
});
export type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;

export const WorkspaceEnsureInputSchema = z.strictObject({
  project_id: ProjectIdSchema,
  start_development_process: z.boolean().optional().default(false),
});
export type WorkspaceEnsureInput = z.infer<typeof WorkspaceEnsureInputSchema>;

export const WorkspaceEnsureResultSchema = z.object({
  ...readinessFields,
  workspace: z.object({
    status: WorkspaceStatusSchema,
  }),
});
export type WorkspaceEnsureResult = z.infer<typeof WorkspaceEnsureResultSchema>;

/** Dashboard-human-only navigation capability for an already-ready workspace. */
export const WorkspacePreviewInputSchema = z.object({
  project_id: ProjectIdSchema,
});
export type WorkspacePreviewInput = z.infer<typeof WorkspacePreviewInputSchema>;

export const WorkspacePreviewResultSchema = z.object({
  preview_url: z.string(),
});
export type WorkspacePreviewResult = z.infer<
  typeof WorkspacePreviewResultSchema
>;

/** Human-only startup in an already-active workspace; no runtime overrides. */
export const WorkspacePreviewStartInputSchema = z
  .object({ project_id: ProjectIdSchema })
  .strict();
export type WorkspacePreviewStartInput = z.infer<
  typeof WorkspacePreviewStartInputSchema
>;
export const WorkspacePreviewStartResultSchema = z
  .object({ preview_url: z.url({ protocol: /^https$/ }) })
  .strict();
export type WorkspacePreviewStartResult = z.infer<
  typeof WorkspacePreviewStartResultSchema
>;

export const WorkspaceReadInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    path: z
      .string()
      .min(1, "Path is required")
      .describe("File path relative to /workspace/project."),
    start_line: z
      .number()
      .int()
      .min(1)
      .default(1)
      .describe(
        "One-based first line, inclusive; continue after returned end_line.",
      ),
    end_line: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe(
        "One-based last line, inclusive; still subject to line and byte caps.",
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_READ_LINES)
      .optional()
      .describe(
        "Maximum lines, not bytes; default 500. Caps the requested range even with end_line.",
      ),
  })
  .refine(
    (val) => val.end_line === undefined || val.end_line >= val.start_line,
    {
      message: "end_line must be greater than or equal to start_line",
      path: ["end_line"],
    },
  );

export type WorkspaceReadInput = z.infer<typeof WorkspaceReadInputSchema>;

export const WorkspaceTextSliceSchema = z.object({
  path: z.string(),
  start_line: z.number().int().min(1),
  end_line: z.number().int().min(0),
  total_lines: z.number().int().min(0),
  truncated: z.boolean(),
  content: z.string(),
});
export type WorkspaceTextSlice = z.infer<typeof WorkspaceTextSliceSchema>;

export const WorkspaceWriteInputSchema = z.object({
  project_id: ProjectIdSchema,
  path: z
    .string()
    .min(1, "Path is required")
    .describe("File path relative to /workspace/project."),
  content: z
    .string()
    .describe(
      "Complete desired file content; never reconstruct from an incomplete read.",
    ),
});
export type WorkspaceWriteInput = z.infer<typeof WorkspaceWriteInputSchema>;

export const WorkspaceWriteResultSchema = z.object({
  path: z.string(),
  written: z.literal(true),
});
export type WorkspaceWriteResult = z.infer<typeof WorkspaceWriteResultSchema>;

export const WorkspaceEditInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    path: z
      .string()
      .min(1, "Path is required")
      .describe("File path relative to /workspace/project."),
    old_text: z
      .string()
      .min(1, "old_text cannot be empty")
      .describe(
        "Exact observed text; missing or ambiguous matches conflict, never fuzzy match.",
      ),
    new_text: z.string(),
    replace_all: z
      .boolean()
      .default(false)
      .describe("Replace all exact matches; false requires one unique match."),
  })
  .strict();
export type WorkspaceEditInput = z.infer<typeof WorkspaceEditInputSchema>;

export const WorkspaceEditResultSchema = z
  .object({
    path: z.string(),
    replacements: z.number().int().min(0),
    changed: z.boolean(),
  })
  .strict();
export type WorkspaceEditResult = z.infer<typeof WorkspaceEditResultSchema>;

export const WorkspaceFileInfoSchema = z.object({
  path: z.string(),
  is_dir: z.boolean(),
  size: z.number(),
});
export type WorkspaceFileInfo = z.infer<typeof WorkspaceFileInfoSchema>;

export const WorkspaceListInputSchema = z.object({
  project_id: ProjectIdSchema,
  path: z
    .string()
    .optional()
    .describe(
      "Directory relative to /workspace/project; omitted lists root children only.",
    ),
});
export type WorkspaceListInput = z.infer<typeof WorkspaceListInputSchema>;

export const WorkspaceListResultSchema = z
  .object({
    files: z.array(WorkspaceFileInfoSchema).max(MAX_LIST_ENTRIES),
    truncated: z.boolean(),
  })
  .refine(
    (value) =>
      new TextEncoder().encode(JSON.stringify(value)).byteLength <=
      MAX_LIST_BYTES,
    "Directory listing exceeds byte budget",
  );
export type WorkspaceListResult = z.infer<typeof WorkspaceListResultSchema>;

export const WorkspaceExecInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    argv: z
      .array(z.string())
      .min(1, "argv must contain at least one command")
      .describe(
        'Argument array, e.g. ["pnpm", "test"]. Shell syntax needs an explicit shell invocation; no automatic concatenation.',
      ),
  })
  .strict();
export type WorkspaceExecInput = z.infer<typeof WorkspaceExecInputSchema>;

export const WorkspaceExecResultSchema = z.object({
  exit_code: z.number(),
  stdout: z.string(),
  stderr: z.string(),
  timed_out: z.boolean(),
  truncated: z.boolean(),
  execution_outcome: z.enum(["completed", "unknown"]),
});
export type WorkspaceExecResult = z.infer<typeof WorkspaceExecResultSchema>;

export const WorkspaceLogsInputSchema = z.object({
  project_id: ProjectIdSchema,
});
export type WorkspaceLogsInput = z.infer<typeof WorkspaceLogsInputSchema>;

export const WorkspaceLogsResultSchema = z.object({
  stdout: z.string(),
  stderr: z.string(),
  truncated: z.boolean(),
  status: z.string(),
});
export type WorkspaceLogsResult = z.infer<typeof WorkspaceLogsResultSchema>;

export const WorkspaceProcessInfoSchema = z.object({
  state: z.string(),
  command: z.array(z.string()),
  cwd: z.string(),
});
export type WorkspaceProcessInfo = z.infer<typeof WorkspaceProcessInfoSchema>;

export const WorkspaceProcessesInputSchema = z.object({
  project_id: ProjectIdSchema,
});
export type WorkspaceProcessesInput = z.infer<
  typeof WorkspaceProcessesInputSchema
>;

export const WorkspaceProcessesResultSchema = z.object({
  processes: z.array(WorkspaceProcessInfoSchema),
});
export type WorkspaceProcessesResult = z.infer<
  typeof WorkspaceProcessesResultSchema
>;

export const WorkspaceCheckpointInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    message: z
      .string()
      .max(500, "Message must be at most 500 characters")
      .optional(),
  })
  .strict();
export type WorkspaceCheckpointInput = z.infer<
  typeof WorkspaceCheckpointInputSchema
>;

export const WorkspaceCheckpointResultSchema = z.object({
  checkpointed: z.literal(true),
  deployment: z.object({
    deployment_id: z.string().refine((value) => {
      try {
        parseId("deployment", value);
        return true;
      } catch {
        return false;
      }
    }, "Invalid deployment ID"),
    status: PublicDeploymentStatusSchema,
    handoff: z.enum(["pending", "accepted"]),
  }),
});
export type WorkspaceCheckpointResult = z.infer<
  typeof WorkspaceCheckpointResultSchema
>;

// Fixed public validation budgets, independent of source/text file limits.
export const WORKSPACE_IMAGE_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxWidth: 1280,
  maxHeight: 720,
  maxPixels: 1280 * 720,
} as const;
export const VerificationImagePathSchema = z
  .string()
  .min(1)
  .max(512)
  .refine(
    (path) =>
      !path.includes("\\") &&
      !path.includes("\0") &&
      path
        .split("/")
        .every(
          (part) =>
            part !== "" && part !== "." && part !== ".." && part !== ".git",
        ) &&
      !/^[a-z][a-z0-9+.-]*:/i.test(path),
    "Expected a relative verification image path",
  );
export const WorkspaceReadImageInputSchema = z
  .object({
    project_id: ProjectIdSchema,
    path: VerificationImagePathSchema.describe(
      "Relative to /workspace/.vibeeasy/verification, e.g. run/screenshot.png. Ephemeral PNG/JPEG only; never source paths or URLs.",
    ),
  })
  .strict();
export const WorkspaceImageResultSchema = z
  .object({
    path: VerificationImagePathSchema,
    mime_type: z.enum(["image/png", "image/jpeg"]),
    width: z.number().int().min(1).max(WORKSPACE_IMAGE_LIMITS.maxWidth),
    height: z.number().int().min(1).max(WORKSPACE_IMAGE_LIMITS.maxHeight),
  })
  .strict()
  .refine(
    (image) => image.width * image.height <= WORKSPACE_IMAGE_LIMITS.maxPixels,
  );
export type WorkspaceImageResult = z.infer<typeof WorkspaceImageResultSchema>;
