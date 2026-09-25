import { Hono } from "hono";
import type { Env } from "./env.js";
import { createApiApp } from "./http/api.js";
import { ContainerProxy, Sandbox } from "./sandbox/container.js";
import { ProjectCoordinator } from "./sandbox/coordinator.js";
import { WorkspaceOperations } from "./sandbox/operations.js";
import { createPreviewApp } from "./sandbox/preview-app.js";

export { ContainerProxy, ProjectCoordinator, Sandbox, WorkspaceOperations };

const api = createApiApp();
const preview = createPreviewApp();

const app = new Hono<{ Bindings: Env }>();

app.all("*", (c) => {
  const hostname = new URL(c.req.url).hostname;
  const sandboxHostname = c.env?.SANDBOX_HOSTNAME;

  if (sandboxHostname && hostname === sandboxHostname) {
    return preview.fetch(c.req.raw, c.env);
  }

  return api.fetch(c.req.raw, c.env);
});

export default app;
