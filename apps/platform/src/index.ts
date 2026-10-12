import { Hono } from "hono";
import { BrowserQuotaLedger } from "./browser/quota.js";
import type { Env } from "./env.js";
import { restError } from "./errors.js";
import { createApiApp } from "./http/api.js";
import { requestTelemetry } from "./observability.js";
import { classifyRequestHost } from "./routing.js";
import { ProjectCoordinator } from "./sandbox/coordinator.js";
import { WorkspaceOperations } from "./sandbox/operations.js";
import { createPreviewApp } from "./sandbox/preview-app.js";
import { ProjectSandbox } from "./sandbox/project-sandbox.js";

export { DeploymentWorkflow } from "./deployments/workflow.js";
export { WorkspaceMaintenance } from "./sandbox/maintenance.js";
export { ProductionMigrationRunner } from "./sandbox/production-migration-runner.js";
export { ProjectMaintenance } from "./sandbox/project-maintenance.js";
export { DirectoryBackupGateway } from "./sandbox/source-backups.js";

export {
  BrowserQuotaLedger,
  ProjectCoordinator,
  ProjectSandbox,
  WorkspaceOperations,
};

const api = createApiApp();
const preview = createPreviewApp();

const app = new Hono<{ Bindings: Env }>();

app.all("*", async (c) => {
  let url: URL;
  try {
    url = new URL(c.req.raw.url);
  } catch {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  try {
    const classification = classifyRequestHost(url, c.env);
    switch (classification.kind) {
      case "control_plane": {
        // Node HTTP harnesses omit the Worker context; deployed fetch forwards it.
        let executionCtx: ExecutionContext | undefined;
        try {
          executionCtx = c.executionCtx as ExecutionContext;
        } catch {
          executionCtx = undefined;
        }
        return await api.fetch(c.req.raw, c.env, executionCtx);
      }

      case "preview_project": {
        const envWithProject = {
          ...c.env,
          PROJECT_PREVIEW: classification.project,
        };
        let executionCtx: ExecutionContext | undefined;
        try {
          executionCtx = c.executionCtx as ExecutionContext;
        } catch {
          /* Node request harness. */
        }
        return await preview.fetch(c.req.raw, envWithProject, executionCtx);
      }

      default:
        return new Response("Not Found", {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
    }
  } catch (err) {
    let lifetime: Pick<ExecutionContext, "waitUntil"> | undefined;
    try {
      lifetime = c.executionCtx;
    } catch {
      /* Node request harness. */
    }
    const errorId = requestTelemetry(
      c.env,
      undefined,
      undefined,
      undefined,
      lifetime,
    ).capture(err);
    return restError(err, errorId);
  }
});

export default app;

export { DeploymentBuildRunner } from "./sandbox/deployment-build-runner.js";
