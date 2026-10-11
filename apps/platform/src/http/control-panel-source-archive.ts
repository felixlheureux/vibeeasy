import { Hono } from "hono";
import { createDatabaseScope } from "../database-scope.js";
import { getQuotaPolicy } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { ProjectSourceArchiveService } from "../projects/source-archive.js";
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
    const archive = await new ProjectSourceArchiveService(
      createDatabaseScope(c.env),
      getQuotaPolicy(c.env),
      new SourceBackupStore(c.env.DEVELOPMENT_SOURCE_BACKUPS),
    ).read(session.principal, c.req.param("projectId"), c.req.raw.signal);
    return new Response(archive.body, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(archive.size),
        "X-VibeEasy-Source-Size": String(archive.size),
        "X-VibeEasy-Source-SHA256": archive.sha256,
        "X-VibeEasy-Source-Commit": archive.commitSha,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
  return app;
}
