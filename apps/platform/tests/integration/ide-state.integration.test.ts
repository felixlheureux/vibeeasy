import {
  formatProjectId,
  newUuidV7,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, expect, inject, it, vi } from "vitest";
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { createApiApp } from "../../src/http/api.js";
import { type AppBindings, withActorIdentity } from "../../src/http/context.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import { createIdeHttp } from "../../src/ide/http.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { ProjectsService } from "../../src/projects/service.js";

const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
const db = dbHandle.db;
const projectId = newUuidV7();
const workspaceId = newUuidV7();
const userId = `state-${newUuidV7()}`;
const publicId = formatProjectId(projectId);
beforeAll(async () => {
  await db.insert(schema.user).values({
    id: userId,
    name: "State",
    email: `${userId}@example.invalid`,
  });
  await db.insert(schema.workspaces).values({
    id: workspaceId,
    name: "State",
    slug: workspaceId,
  });
  await db
    .insert(schema.workspaceMembers)
    .values({ workspaceId, userId, role: "owner" });
  await db.insert(schema.projects).values({
    databaseEnabled: true,
    id: projectId,
    workspaceId,
    name: "State",
    slug: "state",
  });
});
afterAll(async () => {
  await db
    .delete(schema.workspaces)
    .where(eq(schema.workspaces.id, workspaceId));
  await db.delete(schema.user).where(eq(schema.user.id, userId));
  await dbHandle.close();
});

function fixture(status: "ready" | "cold" | "stopped", actor = userId) {
  const runtime = {
    inspect: vi.fn(async () => ({
      status,
      dev_process_id: status === "ready" ? "private-process" : null,
      observation_failed: false,
      compute: status === "cold" ? "cold" : "available",
      source: status === "ready" ? "ready" : "cold",
      semantic_process: "not_running",
      command: { status: "idle" },
      observed_at: 123,
    })),
    ensure: vi.fn(async () => ({ status: "ready", dev_process_id: null })),
  };
  const coordinator = {
    withWorkspaceMutation: vi.fn(async (_id, action) =>
      action({
        current: async () => 1,
        advance: async () => 2,
        effect: async (_kind, run) => run(),
        signal: new AbortController().signal,
        rejectSettled(error): never {
          throw error;
        },
      }),
    ),
  };
  const projects = new ProjectsService(db);
  const mark = vi.fn(async () => {});
  const service = new HeadlessIdeService(
    async (action) =>
      action({
        projects,
      }),
    coordinator,
    mark,
    (lease) => new AdmittedIdeOperations(db, projects, runtime as never, lease),
  );
  const authenticate = vi.fn(async () =>
    Response.json({ user: { id: actor } }),
  );
  const env = { AUTH: { fetch: authenticate } } as unknown as Env;
  const app = new Hono<AppBindings>();
  app.onError((error) =>
    Response.json(
      {
        code:
          error instanceof VibeEasyError ? error.code : "internal.unexpected",
      },
      { status: error instanceof VibeEasyError ? error.status : 500 },
    ),
  );
  app.route(
    "/",
    createIdeHttp((c, action) =>
      withActorIdentity(c, (principal) => action(service, principal)),
    ),
  );
  const request = (path: string, init: RequestInit = {}) =>
    app.request(
      `https://platform.example${path}`,
      { ...init, headers: { Cookie: "session=valid", ...init.headers } },
      env,
    );
  return { runtime, coordinator, mark, service, authenticate, request };
}
async function history() {
  return db
    .select({
      activity: schema.projects.lastActivityAt,
      state: schema.projects.developmentState,
    })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId));
}
it.each(["ready", "cold", "stopped"] as const)(
  "observes %s through real REST without wake, network or activity mutation",
  async (status) => {
    const f = fixture(status);
    const before = await history();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected external status probe"));
    try {
      const response = await f.request(`/${publicId}/workspace`);
      expect(response.status).toBe(200);
      const wire = await response.json();
      const expected = {
        workspace: { status },
        development_process: {
          status: status === "ready" ? "running" : "not_running",
        },
        compute: { status: status === "cold" ? "cold" : "available" },
        source: { status: status === "ready" ? "ready" : "cold" },
        semantic_process: { status: "not_running" },
        command: { status: "idle" },
        observed_at: 123,
      };
      expect(wire).toEqual(expected);
      expect(WorkspaceStateSchema.parse(wire)).toEqual(expected);
      expect(f.runtime.inspect).toHaveBeenCalledExactlyOnceWith(projectId);
      expect(f.runtime.ensure).not.toHaveBeenCalled();
      expect(f.coordinator.withWorkspaceMutation).not.toHaveBeenCalled();
      expect(f.mark).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
      expect(await history()).toEqual(before);
    } finally {
      fetch.mockRestore();
    }
  },
);
it("keeps active source truthful when the local development process is stopped", async () => {
  const f = fixture("ready");
  f.runtime.inspect.mockResolvedValue({
    status: "ready",
    dev_process_id: null,
    observation_failed: false,
    compute: "available",
    source: "ready",
    semantic_process: "not_running",
    command: { status: "idle" },
    observed_at: 123,
  });
  const before = await history();
  const response = await f.request(`/${publicId}/workspace`);
  expect(await response.json()).toEqual({
    workspace: { status: "ready" },
    development_process: { status: "not_running" },
    compute: { status: "available" },
    source: { status: "ready" },
    semantic_process: { status: "not_running" },
    command: { status: "idle" },
    observed_at: 123,
  });
  expect(await history()).toEqual(before);
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(f.coordinator.withWorkspaceMutation).not.toHaveBeenCalled();
});
it("preserves original inspection failure and fails REST without a fabricated cold result", async () => {
  const f = fixture("ready");
  const cause = new Error("native inspection disconnected");
  f.runtime.inspect.mockRejectedValue(cause);
  await expect(f.service.state({ userId }, publicId)).rejects.toBe(cause);
  const response = await f.request(`/${publicId}/workspace`);
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ code: "internal.unexpected" });
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(f.coordinator.withWorkspaceMutation).not.toHaveBeenCalled();
});
it("reports unknown without inventing cold source on incomplete generation evidence", async () => {
  const f = fixture("ready");
  f.runtime.inspect.mockResolvedValue({
    status: "unknown",
    dev_process_id: null,
    observation_failed: true,
    compute: "available",
    source: "unknown",
    source_error: "prepared_source_generation_mismatch",
    semantic_process: "not_running",
    command: { status: "idle" },
    observed_at: 123,
  });
  await expect(f.service.state({ userId }, publicId)).resolves.toMatchObject({
    workspace: { status: "unknown" },
    source: {
      status: "unknown",
      reason: "prepared_source_generation_mismatch",
    },
    development_process: { status: "unknown" },
  });
  expect(f.runtime.ensure).not.toHaveBeenCalled();
});
it("reauthorizes current PostgreSQL membership before passive inspection", async () => {
  const f = fixture("ready", "non-member");
  expect((await f.request(`/${publicId}/workspace`)).status).toBe(404);
  expect(f.runtime.inspect).not.toHaveBeenCalled();
});
it("observes membership revocation on the next status read before runtime access", async () => {
  const f = fixture("ready");
  expect((await f.request(`/${publicId}/workspace`)).status).toBe(200);
  await db
    .delete(schema.workspaceMembers)
    .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
  try {
    expect((await f.request(`/${publicId}/workspace`)).status).toBe(404);
    expect(f.runtime.inspect).toHaveBeenCalledOnce();
  } finally {
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
  }
});
it("keeps explicit local startup at the existing lease-admitted ensure operation", async () => {
  const f = fixture("ready");
  const response = await f.request(`/${publicId}/workspace/ensure`, {
    method: "POST",
    headers: {
      "Idempotency-Key": "fixture",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ start_development_process: true }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    workspace: { status: "ready" },
    development_process: { status: "not_running" },
  });
  expect(f.runtime.ensure).toHaveBeenCalledWith(
    projectId,
    expect.anything(),
    true,
  );
  expect(f.coordinator.withWorkspaceMutation).toHaveBeenCalledOnce();
});
it.each(["preview-url", "preview-start"])(
  "leaves removed %s routes absent in the actual registered API",
  async (operation) => {
    const access = vi.fn(() => {
      throw Error("Absent route accessed provider");
    });
    const env = {
      AUTH: { fetch: access },
      PROJECT_SANDBOX: { getByName: access },
    } as unknown as Env;
    const app = createApiApp();
    for (const method of ["GET", "POST"])
      for (const headers of Array.of<Record<string, string>>(
        {},
        { Cookie: "session=valid", Origin: "https://platform.example" },
        { Authorization: "Bearer token" },
        {
          Cookie: "session=valid",
          Authorization: "Bearer token",
          Origin: "https://platform.example",
        },
        {
          Cookie: "session=valid",
          Origin: "https://foreign.invalid",
          "Sec-Fetch-Site": "cross-site",
        },
      )) {
        const response = await app.request(
          `https://platform.example/v1/projects/${publicId}/workspace/${operation}`,
          { method, headers },
          env,
        );
        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({
          code: "request.not_found",
        });
      }
    expect(access).not.toHaveBeenCalled();
  },
);
