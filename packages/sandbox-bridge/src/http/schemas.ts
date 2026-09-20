import { z } from "zod";

export const WorkspaceStatusSchema = z.enum(["cold", "ready", "stopped"]);

export const WorkspaceStateSchema = z.object({
  workspace_id: z.string(),
  status: WorkspaceStatusSchema,
  branch: z.string(),
  head_sha: z.string().nullable().optional(),
  dev_process_id: z.string().nullable().optional(),
  dev_process_pid: z.number().nullable().optional(),
  dev_process_port: z.number().nullable().optional(),
});

export const HydrateRequestSchema = z.object({
  repository_full_name: z.string().min(1),
  branch: z.string().min(1),
});

export const EnsureRequestSchema = z.object({
  repository_full_name: z.string().min(1),
  branch: z.string().min(1),
});

export const WorkspaceTimingsSchema = z.object({
  git_hydrate_ms: z.number(),
  dependency_install_ms: z.number(),
  dev_server_ready_ms: z.number(),
  ensure_total_ms: z.number(),
});

export const EnsureResponseSchema = z.object({
  workspace: WorkspaceStateSchema,
  sandbox_url: z.string().optional(),
  timings_ms: WorkspaceTimingsSchema.optional(),
});

export const ExecRequestSchema = z.object({
  argv: z.array(z.string()).min(1),
  cwd: z.string().optional(),
  env: z.record(z.string()).optional(),
  timeout_ms: z.number().int().optional(),
});

export const ExecResultSchema = z.object({
  exit_code: z.number().int(),
  stdout: z.string(),
  stderr: z.string(),
  timed_out: z.boolean(),
  truncated: z.boolean(),
});

export const CheckpointRequestSchema = z.object({
  message: z.string().optional(),
});

export const CheckpointResultSchema = z.object({
  commit_sha: z.string(),
  branch: z.string(),
});

export const FileEntrySchema = z.object({
  path: z.string(),
  is_dir: z.boolean(),
  size: z.number(),
});

export const FileListResponseSchema = z.object({
  files: z.array(FileEntrySchema),
});

export const LogsResponseSchema = z.object({
  process_id: z.string().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  truncated: z.boolean(),
  status: z.string(),
});

export const LifecycleResponseSchema = z.object({
  status: z.string(),
  message: z.string().optional(),
});

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.unknown()).optional(),
  }),
});
