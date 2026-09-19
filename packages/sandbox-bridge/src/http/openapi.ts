import { createRoute, z } from "@hono/zod-openapi";
import {
  CheckpointRequestSchema,
  CheckpointResultSchema,
  EnsureRequestSchema,
  EnsureResponseSchema,
  ErrorResponseSchema,
  ExecRequestSchema,
  ExecResultSchema,
  FileListResponseSchema,
  HydrateRequestSchema,
  LifecycleResponseSchema,
  LogsResponseSchema,
  WorkspaceStateSchema,
} from "./schemas.js";

const IdParamSchema = z.object({
  id: z.string().openapi({ param: { name: "id", in: "path" }, example: "ws_01jxyz" }),
});

export const getStateRoute = createRoute({
  method: "get",
  path: "/v1/workspaces/{id}",
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: {
      content: { "application/json": { schema: z.object({ workspace: WorkspaceStateSchema }) } },
      description: "Workspace state",
    },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    404: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Workspace not found" },
  },
});

export const hydrateRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/hydrate",
  request: {
    params: IdParamSchema,
    body: { content: { "application/json": { schema: HydrateRequestSchema } } },
  },
  responses: {
    200: { content: { "application/json": { schema: LifecycleResponseSchema } }, description: "Workspace hydrated from Git" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Hydration error" },
  },
});

export const ensureRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/ensure",
  request: {
    params: IdParamSchema,
    body: { content: { "application/json": { schema: EnsureRequestSchema } } },
  },
  responses: {
    200: { content: { "application/json": { schema: EnsureResponseSchema } }, description: "Workspace hydrated and ready" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Container error" },
  },
});

export const execRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/exec",
  request: {
    params: IdParamSchema,
    body: { content: { "application/json": { schema: ExecRequestSchema } } },
  },
  responses: {
    200: { content: { "application/json": { schema: ExecResultSchema } }, description: "Command executed" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Execution error" },
  },
});

export const checkpointRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/checkpoint",
  request: {
    params: IdParamSchema,
    body: { content: { "application/json": { schema: CheckpointRequestSchema } } },
  },
  responses: {
    200: { content: { "application/json": { schema: CheckpointResultSchema } }, description: "Workspace checkpointed to Git" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Git error" },
  },
});

export const getFilesRoute = createRoute({
  method: "get",
  path: "/v1/workspaces/{id}/files",
  request: {
    params: IdParamSchema,
    query: z.object({
      path: z.string().optional(),
    }),
  },
  responses: {
    200: { content: { "application/json": { schema: FileListResponseSchema } }, description: "List of files" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Filesystem error" },
  },
});

export const getLogsRoute = createRoute({
  method: "get",
  path: "/v1/workspaces/{id}/logs",
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: { content: { "application/json": { schema: LogsResponseSchema } }, description: "Dev server logs" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
    500: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Error fetching logs" },
  },
});

export const destroyRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/destroy",
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: { content: { "application/json": { schema: LifecycleResponseSchema } }, description: "Workspace container destroyed" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
  },
});
