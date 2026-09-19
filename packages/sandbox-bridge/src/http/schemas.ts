import { z } from "zod";

export const WorkspaceStatusSchema = z.enum(["cold", "ready", "stopped"]);

export const WorkspaceStateSchema = z.object({
  workspace_id: z.string(),
  status: WorkspaceStatusSchema,
  branch: z.string(),
  head_sha: z.string().nullable().optional(),
  dev_process_id: z.string().nullable().optional(),
  dev_process_port: z.number().nullable().optional(),
});

export const EnsureRequestSchema = z.object({
  repository: z.string(),
  branch: z.string().default("vibeeasy/dev"),
  dev_command: z.string().optional(),
  dev_port: z.number().int().optional(),
});

export const EnsureResponseSchema = z.object({
  workspace: WorkspaceStateSchema,
  preview_url: z.string().optional(),
});

export const ExecRequestSchema = z.object({
  command: z.string().min(1),
  args: z.array(z.string()).optional(),
  cwd: z.string().optional(),
  env: z.record(z.string()).optional(),
  timeout_ms: z.number().int().optional(),
});

export const ExecResultSchema = z.object({
  exit_code: z.number().int(),
  stdout: z.string(),
  stderr: z.string(),
});

export const CheckpointRequestSchema = z.object({
  message: z.string().optional(),
  branch: z.string().default("vibeeasy/dev"),
});

export const CheckpointResultSchema = z.object({
  commit_sha: z.string(),
  branch: z.string(),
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
