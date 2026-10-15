import { ProjectIdSchema } from "@vibeeasy/contracts";
import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { getQuotaPolicy } from "../env.js";
import { restError, VibeEasyError } from "../errors.js";
import { requestTelemetry } from "../observability.js";
import { ProjectSourceArchiveService } from "../projects/source-archive.js";
import { SourceArchiveCancelled } from "../projects/source-archive-cancelled.js";
import { SourceBackupStore } from "../sandbox/source-backup-store.js";
import type { AppBindings } from "./context.js";
import { createSessionVerifier } from "./session-verifier.js";

export function createControlPanelSourceArchive() {
  const app = new Hono<AppBindings>();
  app.use("/projects/:projectId/source-archive", async (c, next) => {
    await next();
    c.header("Cache-Control", "private, no-store");
    c.header("X-Content-Type-Options", "nosniff");
  });
  app.get("/projects/:projectId/source-archive", async (c) => {
    if (!c.req.header("Cookie") || c.req.raw.headers.has("Authorization"))
      throw new VibeEasyError("auth.required");
    const session = await createSessionVerifier(c.env).verify(c.req.raw);
    if (session.kind !== "authenticated")
      throw new VibeEasyError("auth.required");
    if (new URL(c.req.url).search)
      throw new VibeEasyError("request.validation_failed");
    const project = ProjectIdSchema.safeParse(c.req.param("projectId"));
    if (!project.success) throw new VibeEasyError("request.validation_failed");
    let lifetime: Pick<ExecutionContext, "waitUntil"> | undefined;
    try {
      lifetime = c.executionCtx;
    } catch {
      /* Node request harness. */
    }
    const telemetry = (
      c.get("telemetry") ??
      requestTelemetry(c.env, undefined, undefined, undefined, lifetime)
    ).child({ actor_id: session.principal.userId, project_id: project.data });
    c.set("telemetry", telemetry);
    const correlation = telemetry.correlation;
    const correlate = (response: Response) => {
      if (correlation.request_id)
        response.headers.set("Request-Id", correlation.request_id);
      if (correlation.operation_id)
        response.headers.set("Operation-Id", correlation.operation_id);
      return response;
    };
    let archive: Awaited<ReturnType<ProjectSourceArchiveService["read"]>>;
    try {
      archive = await new ProjectSourceArchiveService(
        createDatabaseScope(c.env),
        getQuotaPolicy(c.env),
        new SourceBackupStore(c.env.DEVELOPMENT_SOURCE_BACKUPS, {
          captureFailure: (cause) => {
            const receipt = telemetry.captureReceipt(cause);
            return receipt?.console === "emitted"
              ? receipt.error_id
              : undefined;
          },
          retain: (work) => lifetime?.waitUntil(work),
        }),
      ).read(session.principal, project.data, c.req.raw.signal);
    } catch (cause) {
      // Caller cancellation is expected; preserve the existing safe public shape.
      if (cause instanceof SourceArchiveCancelled)
        return correlate(restError(cause));
      throw cause;
    }
    return correlate(
      new Response(archive.body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(archive.size),
          "X-VibeEasy-Source-Size": String(archive.size),
          "X-VibeEasy-Source-SHA256": archive.sha256,
          "X-VibeEasy-Source-Commit": archive.commitSha,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }),
    );
  });
  return app;
}
