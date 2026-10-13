import {
  formatProjectId,
  newUuidV7,
  type PreviewReadiness,
  WorkspacePreviewResultSchema,
  WorkspacePreviewStartResultSchema,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, expect, inject, it, vi } from "vitest";
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { type AppBindings, withActorIdentity } from "../../src/http/context.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import type { SourceGenerationLease } from "../../src/ide/coordinator-client.js";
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
  await db.insert(schema.projects).values({
    databaseEnabled: true,
    id: projectId,
    workspaceId,
    name: "Preview",
    slug: "preview",
  });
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
    inspect: vi.fn(async () => ({
      status,
      dev_process_id: status === "ready" ? "private-process" : null,
    })),
    ensure: vi.fn(),
    startActiveDevelopmentProcess: vi.fn(
      async (_projectId: string, _source: unknown) => {
        const state = await runtime.inspect();
        if (state.status !== "ready")
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("active_workspace_required"),
          });
        return { status: "ready" as const, dev_process_id: "one-managed-role" };
      },
    ),
  };
  const current = vi.fn(async () => 1);
  const lease: SourceGenerationLease = {
    signal: new AbortController().signal,
    current,
    advance: async () => 2,
    effect: async (_kind, action) => action(),
    rejectSettled(error): never {
      throw error;
    },
  };
  let tail = Promise.resolve();
  const coordinator = {
    withProjectLease: vi.fn(
      async <T>(
        _id: string,
        action: (lease: SourceGenerationLease) => Promise<T>,
      ) => {
        const previous = tail;
        const completed = Promise.withResolvers<void>();
        tail = completed.promise;
        await previous;
        try {
          return await action(lease);
        } finally {
          completed.resolve();
        }
      },
    ),
  };
  let issued = 0;
  const issuer = {
    issuePreviewUrl: vi.fn(
      async () => `https://preview.example.invalid/s/fresh-${++issued}`,
    ),
  };
  const observer = {
    observe: vi.fn(
      async (): Promise<PreviewReadiness> => ({
        status: "available",
        reason: "none",
      }),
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
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            observer,
          ),
      }),
    coordinator,
    async () => {}, // Scheduling has its own real DO/native proof.
  );
  const app = new Hono<AppBindings>();
  app.use("*", async (c, next) => {
    if (/\/preview-(url|start)$/.test(c.req.path))
      c.set("actor", { userId: "untrusted-pre-resolved" });
    await next();
  });
  const authenticate = vi.fn(async (request: Request) =>
    Response.json(
      request.headers.get("Cookie") === "better-auth.session_token=valid"
        ? { user: { id: actor } }
        : null,
    ),
  );
  const env = { AUTH: { fetch: authenticate } } as unknown as Env;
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
  function request(path: string, init: RequestInit = {}) {
    return app.request(
      `https://platform.example${path}`,
      {
        ...init,
        headers: init.headers ?? {
          Cookie: "better-auth.session_token=valid",
          Origin: "https://platform.example",
        },
      },
      env,
    );
  }
  return {
    app,
    request,
    runtime,
    coordinator,
    issuer,
    service,
    observer,
    authenticate,
    current,
  };
}

it("issues fresh ready-only capabilities through REST without ensure or mutation admission", async () => {
  const { request, runtime, coordinator, issuer, authenticate } =
    fixture("ready");
  const first = await request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("no-store");
  const firstUrl = WorkspacePreviewResultSchema.parse(
    await first.json(),
  ).preview_url;
  const second = await request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(
    WorkspacePreviewResultSchema.parse(await second.json()).preview_url,
  ).not.toBe(firstUrl);
  expect(runtime.inspect).toHaveBeenCalledWith(projectId);
  expect(issuer.issuePreviewUrl).toHaveBeenCalledTimes(2);
  expect(authenticate).toHaveBeenCalledTimes(2);
  expect(issuer.issuePreviewUrl).toHaveBeenCalledWith(projectId);
  expect(runtime.ensure).not.toHaveBeenCalled();
  expect(coordinator.withProjectLease).not.toHaveBeenCalled();
});

it.each(["cold", "stopped"] as const)(
  "rejects %s runtime, including stale browser readiness, without startup",
  async (status) => {
    const { request, runtime, coordinator, issuer } = fixture(status);
    const response = await request(`/${publicId}/workspace/preview-url`, {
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
  const { service, request, runtime, issuer } = fixture("ready", "non-member");
  const response = await request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(await response.json()).toEqual({ code: "workspace.not_found" });
  await expect(
    service.previewUrl({ userId: "non-member" }, publicId),
  ).rejects.toMatchObject({ code: "workspace.not_found" });
  expect(runtime.inspect).not.toHaveBeenCalled();
  expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
});

it("rejects invalid selectors before service access and exposes no GET capability mutation", async () => {
  const { request, runtime, issuer } = fixture("ready");
  const response = await request("/prj_invalid/workspace/preview-url", {
    method: "POST",
  });
  expect(await response.json()).toEqual({ code: "request.invalid_id" });
  expect((await request(`/${publicId}/workspace/preview-url`)).status).toBe(
    404,
  );
  expect(runtime.inspect).not.toHaveBeenCalled();
  expect(issuer.issuePreviewUrl).not.toHaveBeenCalled();
});

it("rejects archived Projects before runtime access", async () => {
  const { service, request, runtime, issuer } = fixture("ready");
  await db
    .update(schema.projects)
    .set({ archivedAt: new Date() })
    .where(eq(schema.projects.id, projectId));
  try {
    const response = await request(`/${publicId}/workspace/preview-url`, {
      method: "POST",
    });
    expect(await response.json()).toEqual({ code: "project.archived" });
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

it.each(["cold", "stopped"] as const)(
  "observes %s through REST without compute, admission, capability or network",
  async (status) => {
    const f = fixture(status);
    const response = await f.request(`/${publicId}/workspace`);
    expect(response.status).toBe(200);
    expect(WorkspaceStateSchema.parse(await response.json())).toEqual({
      workspace: { status },
      preview_start: { status: "unavailable", reason: "workspace_not_ready" },
      development_process: { status: "not_running" },
      preview: { status: "unavailable", reason: "workspace_not_ready" },
    });
    expect(f.observer.observe).not.toHaveBeenCalled();
    expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
    expect(f.runtime.ensure).not.toHaveBeenCalled();
    expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
  },
);

it.each([
  { status: "available", reason: "none" },
  { status: "unavailable", reason: "preview_route_unavailable" },
  { status: "unavailable", reason: "application_unavailable" },
  { status: "unknown", reason: "observation_failed" },
] as const)(
  "preserves runtime truth with one preview observation: $reason",
  async (preview) => {
    const f = fixture("ready");
    f.observer.observe.mockResolvedValue(preview);
    const before = await db
      .select({ activity: schema.projects.lastActivityAt })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(await f.service.state({ userId }, publicId)).toEqual({
      workspace: { status: "ready" },
      preview_start: { status: "available", reason: "none" },
      development_process: { status: "running" },
      preview,
    });
    expect(f.observer.observe).toHaveBeenCalledOnce();
    expect(f.runtime.inspect).toHaveBeenCalledOnce();
    expect(f.runtime.ensure).not.toHaveBeenCalled();
    expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
    expect(
      await db
        .select({ activity: schema.projects.lastActivityAt })
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId)),
    ).toEqual(before);
  },
);

it("does not expose issuer or observer failures or probe unauthorized Projects", async () => {
  const f = fixture("ready");
  f.issuer.issuePreviewUrl.mockRejectedValue(
    new Error("private token or provider"),
  );
  expect(await f.service.state({ userId }, publicId)).toMatchObject({
    workspace: { status: "ready" },
    preview: { status: "unknown", reason: "observation_failed" },
  });
  expect(f.observer.observe).not.toHaveBeenCalled();
  await expect(
    f.service.state({ userId: "non-member" }, publicId),
  ).rejects.toMatchObject({ code: "workspace.not_found" });
  expect(f.runtime.inspect).toHaveBeenCalledOnce();
});

it.each([
  { name: "anonymous", headers: {}, status: 401, authCalls: 0 },
  {
    name: "bearer with forged origin",
    headers: {
      Authorization: "Bearer delegated",
      Origin: "https://platform.example",
    },
    status: 401,
    authCalls: 0,
  },
  {
    name: "mixed credentials",
    headers: {
      Cookie: "better-auth.session_token=valid",
      Authorization: "Bearer delegated",
      Origin: "https://platform.example",
    },
    status: 401,
    authCalls: 0,
  },
  {
    name: "empty Authorization header",
    headers: {
      Cookie: "better-auth.session_token=valid",
      Authorization: "",
      Origin: "https://platform.example",
    },
    status: 401,
    authCalls: 0,
  },
  {
    name: "invalid or revoked session",
    headers: {
      Cookie: "better-auth.session_token=revoked",
      Origin: "https://platform.example",
    },
    status: 401,
    authCalls: 1,
  },
  {
    name: "missing origin",
    headers: { Cookie: "better-auth.session_token=valid" },
    status: 403,
    authCalls: 0,
  },
  {
    name: "foreign origin",
    headers: {
      Cookie: "better-auth.session_token=valid",
      Origin: "https://attacker.invalid",
    },
    status: 403,
    authCalls: 0,
  },
  {
    name: "cross-site fetch",
    headers: {
      Cookie: "better-auth.session_token=valid",
      Origin: "https://platform.example",
      "Sec-Fetch-Site": "cross-site",
    },
    status: 403,
    authCalls: 0,
  },
])(
  "denies $name before provider access even with a pre-resolved principal",
  async ({ headers, status, authCalls }) => {
    for (const operation of ["preview-url", "preview-start"]) {
      const f = fixture("ready");
      const response = await f.request(`/${publicId}/workspace/${operation}`, {
        method: "POST",
        headers,
      });
      expect(response.status).toBe(status);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(f.authenticate).toHaveBeenCalledTimes(authCalls);
      expect(f.runtime.inspect).not.toHaveBeenCalled();
      expect(f.runtime.ensure).not.toHaveBeenCalled();
      expect(f.runtime.startActiveDevelopmentProcess).not.toHaveBeenCalled();
      expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
      expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
    }
  },
);

it("fails closed on Auth unavailability before runtime inspection", async () => {
  const f = fixture("ready");
  f.authenticate.mockRejectedValue(new Error("Auth unavailable"));
  const response = await f.request(`/${publicId}/workspace/preview-url`, {
    method: "POST",
  });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ code: "auth.unavailable" });
  expect(f.runtime.inspect).not.toHaveBeenCalled();
  expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
});

it("rechecks revoked PostgreSQL membership on each human navigation", async () => {
  const f = fixture("ready");
  expect(
    (await f.request(`/${publicId}/workspace/preview-url`, { method: "POST" }))
      .status,
  ).toBe(200);
  await db
    .delete(schema.workspaceMembers)
    .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
  try {
    const denied = await f.request(`/${publicId}/workspace/preview-url`, {
      method: "POST",
    });
    expect(denied.status).toBe(404);
    expect(await denied.json()).toEqual({ code: "workspace.not_found" });
    expect(f.authenticate).toHaveBeenCalledTimes(2);
    expect(f.runtime.inspect).toHaveBeenCalledOnce();
    expect(f.issuer.issuePreviewUrl).toHaveBeenCalledOnce();
    expect(f.runtime.ensure).not.toHaveBeenCalled();
    expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
  } finally {
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
  }
});

it("returns active-no-process eligibility through parsed REST without probing or granting navigation", async () => {
  const f = fixture("ready");
  f.runtime.inspect.mockResolvedValue({
    status: "ready",
    dev_process_id: null,
  });
  const before = await db
    .select({ activity: schema.projects.lastActivityAt })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId));
  const response = await f.request(`/${publicId}/workspace`);
  expect(response.status).toBe(200);
  expect(WorkspaceStateSchema.parse(await response.json())).toEqual({
    workspace: { status: "ready" },
    development_process: { status: "not_running" },
    preview: {
      status: "unavailable",
      reason: "development_process_not_running",
    },
    preview_start: { status: "available", reason: "none" },
  });
  await expect(
    f.service.previewUrl({ userId }, publicId),
  ).rejects.toMatchObject({ code: "workspace.unavailable" });
  expect(f.observer.observe).not.toHaveBeenCalled();
  expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
  expect(
    await db
      .select({ activity: schema.projects.lastActivityAt })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId)),
  ).toEqual(before);
});

async function projectHistory() {
  return db
    .select({
      state: schema.projects.developmentState,
      activity: schema.projects.lastActivityAt,
    })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId));
}
const startupPath = `/${publicId}/workspace/preview-start`;
it("starts active/no-server under one lease, verifies preview and returns parsed private navigation", async () => {
  const f = fixture("ready");
  f.runtime.inspect.mockResolvedValue({
    status: "ready",
    dev_process_id: null,
  });
  const response = await f.request(startupPath, { method: "POST" });
  expect(response.status).toBe(200);
  expect(
    WorkspacePreviewStartResultSchema.parse(await response.json()),
  ).toEqual({ preview_url: "https://preview.example.invalid/s/fresh-1" });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(f.runtime.startActiveDevelopmentProcess).toHaveBeenCalledWith(
    projectId,
    expect.objectContaining({ branch: "vibeeasy/dev" }),
  );
  expect(f.coordinator.withProjectLease).toHaveBeenCalledOnce();
  expect(f.observer.observe).toHaveBeenCalledWith(
    "https://preview.example.invalid/s/fresh-1",
  );
  expect(f.runtime.ensure).not.toHaveBeenCalled();
});
it.each(["cold", "stopped"] as const)(
  "refuses %s startup without activation/history/activity",
  async (state) => {
    const f = fixture(state);
    const before = await projectHistory();
    const response = await f.request(startupPath, { method: "POST" });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "workspace.unavailable" });
    expect(await projectHistory()).toEqual(before);
    expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
    expect(f.runtime.ensure).not.toHaveBeenCalled();
  },
);
it.each(["stop", "revoke"] as const)(
  "revalidates %s while waiting for admission",
  async (change) => {
    const f = fixture("ready");
    const entered = Promise.withResolvers<void>();
    const admit = Promise.withResolvers<void>();
    const original = f.coordinator.withProjectLease.getMockImplementation();
    f.coordinator.withProjectLease.mockImplementationOnce(
      async (id, action) => {
        entered.resolve();
        await admit.promise;
        if (!original) throw new Error("missing coordinator");
        return original(id, action);
      },
    );
    const before = await projectHistory();
    const pending = f.request(startupPath, { method: "POST" });
    await entered.promise;
    try {
      if (change === "stop")
        f.runtime.inspect.mockResolvedValue({
          status: "stopped",
          dev_process_id: null,
        });
      else
        await db
          .delete(schema.workspaceMembers)
          .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
      admit.resolve();
      expect((await pending).status).toBe(change === "stop" ? 503 : 404);
      expect(await projectHistory()).toEqual(before);
      if (change === "revoke")
        expect(f.runtime.startActiveDevelopmentProcess).not.toHaveBeenCalled();
      expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
      expect(f.runtime.ensure).not.toHaveBeenCalled();
    } finally {
      admit.resolve();
      await pending;
      if (change === "revoke")
        await db
          .insert(schema.workspaceMembers)
          .values({ workspaceId, userId, role: "owner" });
    }
  },
);
it("denies wrong human Project membership before admission/runtime", async () => {
  const f = fixture("ready", "non-member");
  expect((await f.request(startupPath, { method: "POST" })).status).toBe(404);
  expect(f.coordinator.withProjectLease).not.toHaveBeenCalled();
  expect(f.runtime.startActiveDevelopmentProcess).not.toHaveBeenCalled();
});
it("serializes concurrent startup calls and uses only the same managed role port", async () => {
  const f = fixture("ready");
  let active = 0;
  f.runtime.startActiveDevelopmentProcess.mockImplementation(async () => {
    expect(++active).toBe(1);
    await Promise.resolve();
    active--;
    return { status: "ready", dev_process_id: "one-managed-role" };
  });
  const responses = await Promise.all([
    f.request(startupPath, { method: "POST" }),
    f.request(startupPath, { method: "POST" }),
  ]);
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  expect(f.runtime.startActiveDevelopmentProcess).toHaveBeenCalledTimes(2);
  expect(f.runtime.ensure).not.toHaveBeenCalled();
});
it.each([
  "workspace.outcome_unknown",
  "workspace.source_continuity_unknown",
] as const)("preserves %s without runtime replay/navigation", async (code) => {
  const f = fixture("ready");
  f.runtime.startActiveDevelopmentProcess.mockRejectedValueOnce(
    new VibeEasyError(code, { cause: new Error("private evidence") }),
  );
  const before = await projectHistory();
  const response = await f.request(startupPath, { method: "POST" });
  expect(await response.json()).toEqual({ code });
  expect(f.runtime.startActiveDevelopmentProcess).toHaveBeenCalledOnce();
  expect(f.issuer.issuePreviewUrl).not.toHaveBeenCalled();
  expect(f.runtime.ensure).not.toHaveBeenCalled();
  expect(await projectHistory()).toEqual(before);
});
it.each([
  { status: "unavailable", reason: "application_unavailable" },
  { status: "unknown", reason: "observation_failed" },
] as const)(
  "withholds navigation on $status readiness without startup replay",
  async (readiness) => {
    const f = fixture("ready");
    f.observer.observe.mockResolvedValue(readiness);
    const response = await f.request(startupPath, { method: "POST" });
    expect(response.status).toBe(readiness.status === "unknown" ? 504 : 503);
    expect(await response.json()).toEqual({
      code:
        readiness.status === "unknown"
          ? "workspace.outcome_unknown"
          : "workspace.unavailable",
    });
    expect(f.runtime.startActiveDevelopmentProcess).toHaveBeenCalledOnce();
    expect(f.observer.observe).toHaveBeenCalledOnce();
    expect(f.runtime.ensure).not.toHaveBeenCalled();
  },
);
