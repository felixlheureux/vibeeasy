import { Hono } from "hono";
import { BrowserQuotaLedger } from "./browser/quota.js";
import type { Env } from "./env.js";
import { createApiApp } from "./http/api.js";
import { classifyRequestHost } from "./routing.js";
import { ContainerProxy, Sandbox } from "./sandbox/container.js";
import { ProjectCoordinator } from "./sandbox/coordinator.js";
import { WorkspaceOperations } from "./sandbox/operations.js";
import { createPreviewApp } from "./sandbox/preview-app.js";

export {
  BrowserQuotaLedger,
  ContainerProxy,
  ProjectCoordinator,
  Sandbox,
  WorkspaceOperations,
};

const api = createApiApp();
const preview = createPreviewApp();

const app = new Hono<{ Bindings: Env }>();

app.all("*", (c) => {
  let url: URL;
  try {
    url = new URL(c.req.raw.url);
  } catch {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const classification = classifyRequestHost(url, c.env);

  try {
    switch (classification.kind) {
      case "control_plane":
        return api.fetch(c.req.raw, c.env);

      case "preview_project": {
        const envWithProject = {
          ...c.env,
          PROJECT_PREVIEW: classification.project,
        };
        return preview.fetch(c.req.raw, envWithProject);
      }

      case "preview_shared":
        return preview.fetch(c.req.raw, c.env);

      case "unknown":
      default:
        return new Response("Not Found", {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
    }
  } catch (err) {
    console.error("Platform worker routing error:", err);
    throw err;
  }
});

export default app;
