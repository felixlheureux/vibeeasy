import {
  formatProjectId,
  newUuidV7,
  WorkspacePreviewResultSchema,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, expect, inject, it, vi } from "vitest";
import { VibeEasyError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import { createIdeHttp } from "../../src/ide/http.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { ProjectsService } from "../../src/projects/service.js";

const db = createDb(inject("databaseUrl"));
const projectId = newUuidV7();
const workspaceId = newUuidV7();
const userId = `preview-${newUuidV7()}`;
const publicId = formatProjectId(projectId);
beforeAll(async () => {
  await db.insert(schema.user).values({
    id: userId,
    name: "Preview",
    email: `${userId}@example.invalid`,
  });
  await db.insert(schema.workspaces).values({
    id: workspaceId,
    name: "Preview",
    slug: workspaceId,
  });
  await db
    .insert(schema.workspaceMembers)
    .values({ workspaceId, userId, role: "owner" });
  await db
    .insert(schema.projects)
    .values({ id: projectId, workspaceId, name: "Preview", slug: "preview" });
});
afterAll(async () => {
  await db
    .delete(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId));
  await db.delete(schema.user).where(eq(schema.user.id, userId));
  await db.$client.end();
});

function fixture(status: "ready" | "cold" | "stopped", actor = userId) {
  const runtime = {
    inspect: vi.fn(async () => ({ status })),
    ensure: vi.fn(),
  };
  const coordinator = { withProjectLease: vi.fn() };
  let issued = 0;
  const issuer = {
    issuePreviewUrl: vi.fn(
      async () => `https://preview.example.invalid/s/fresh-${++issued}`,
    ),
  };
  const projects = new ProjectsService(db);
  const service = new HeadlessIdeService(
    async (action) =>
      action({
        projects,
        operations: (lease) =>
          new AdmittedIdeOperations(
            db,
            projects,
            runtime as never,
            lease,
            issuer,
          ),
      }),
    coordinator,
    async () => {}, // Scheduling has its own real DO/native proof.
  );
  const app = new Hono<AppBindings>();
  app.onError((error, c) =>
    c.json(
      {
        code:
          error instanceof VibeEasyError ? error.code : "internal.unexpected",
      },
      409,
    ),
  );
  app.route(
    "/",
    createIdeHttp(async (_c, action) => action(service, { userId: actor })),
  );
  return { app, runtime, coordinator, issuer, service };
}

it("issues fresh ready-only capabilities through REST without ensure or mutation admission", async () => {
  const { app, runtime, coordinator, issuer } = fixture("ready");
  const first = await app.request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("no-store");
  const firstUrl = WorkspacePreviewResultSchema.parse(
    await first.json(),
  ).preview_url;
  const second = await app.request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(
    WorkspacePreviewResultSchema.parse(await second.json()).preview_url,
  ).not.toBe(firstUrl);
  expect(runtime.inspect).toHaveBeenCalledWith(projectId);
  expect(issuer.issuePreviewUrl).toHaveBeenCalledWith(projectId);
  expect(runtime.ensure).not.toHaveBeenCalled();
  expect(coordinator.withProjectLease).not.toHaveBeenCalled();
});

it.each(["cold", "stopped"] as const)(
  "rejects %s runtime, including stale browser readiness, without startup",
  async (status) => {
    const { app, runtime, coordinator, issuer } = fixture(status);
    const response = await app.request(`/${publicId}/workspace/preview-url`, {
      method: "POST",
    });
    expect(await response.json()).toEqual({ code: "workspace.unavailable" });
    expect(runtime.inspect).toHaveBeenCalledOnce();
    expect(runtime.ensure).not.toHaveBeenCalled();
    expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
    expect(coordinator.withProjectLease).not.toHaveBeenCalled();
  },
);

it("checks current membership before runtime or capability access", async () => {
  const { service, runtime, issuer } = fixture("ready", "non-member");
  await expect(
    service.previewUrl({ userId: "non-member" }, publicId),
  ).rejects.toMatchObject({ code: "workspace.not_found" });
  expect(runtime.inspect).not.toHaveBeenCalled();
  expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
});

it("rejects invalid selectors before service access and exposes no GET capability mutation", async () => {
  const { app, runtime, issuer } = fixture("ready");
  const response = await app.request("/prj_invalid/workspace/preview-url", {
    method: "POST",
  });
  expect(await response.json()).toEqual({ code: "request.invalid_id" });
  expect((await app.request(`/${publicId}/workspace/preview-url`)).status).toBe(
    404,
  );
  expect(runtime.inspect).not.toHaveBeenCalled();
  expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
});

it("rejects archived Projects before runtime access", async () => {
  const { service, runtime, issuer } = fixture("ready");
  await db
    .update(schema.projects)
    .set({ archivedAt: new Date() })
    .where(eq(schema.projects.id, projectId));
  try {
    await expect(
      service.previewUrl({ userId }, publicId),
    ).rejects.toMatchObject({ code: "project.archived" });
    expect(runtime.inspect).not.toHaveBeenCalled();
    expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
  } finally {
    await db
      .update(schema.projects)
      .set({ archivedAt: null })
      .where(eq(schema.projects.id, projectId));
  }
});
