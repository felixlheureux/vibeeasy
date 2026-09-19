import { createRoute, z } from "@hono/zod-openapi";
import {
  CheckpointRequestSchema,
  CheckpointResultSchema,
  EnsureRequestSchema,
  EnsureResponseSchema,
  ErrorResponseSchema,
  ExecRequestSchema,
  ExecResultSchema,
  LifecycleResponseSchema,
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

export const recreateRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/recreate",
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: { content: { "application/json": { schema: LifecycleResponseSchema } }, description: "Workspace container reset" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
  },
});

export const stopRoute = createRoute({
  method: "post",
  path: "/v1/workspaces/{id}/stop",
  request: {
    params: IdParamSchema,
  },
  responses: {
    200: { content: { "application/json": { schema: LifecycleResponseSchema } }, description: "Workspace dev server stopped" },
    400: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Bad request" },
    401: { content: { "application/json": { schema: ErrorResponseSchema } }, description: "Unauthorized" },
  },
});
