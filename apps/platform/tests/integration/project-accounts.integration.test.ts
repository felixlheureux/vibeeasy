import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  ProjectAccountOperationSchema,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  inject,
  it,
  vi,
} from "vitest";
import { handleControlPanel } from "../../../control-panel/src/worker.js";
import { liveAppAuthResolver } from "../../src/deployments/live-app-auth.js";
import { DeploymentPublisher } from "../../src/deployments/publisher.js";
import type { Env } from "../../src/env.js";
import { restError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createProjectAccountsHttp } from "../../src/project-accounts/http.js";
import {
  type AccountSelection,
  ProjectAccountsService,
} from "../../src/project-accounts/service.js";
import { AuthorizedAccountTargets } from "../../src/project-accounts/targets.js";
import { publicationFixture } from "./support/publication-fixture.js";

const password = "  browser-only-password  ";
const input = { email: " First@Example.com ", name: " First 人 ", password };
describe("Project Accounts with real PostgreSQL authorization and current release", () => {
  let f: Awaited<ReturnType<typeof publicationFixture>>;
  let userId: string;
  let service: ProjectAccountsService;
  let targets: AuthorizedAccountTargets;
  const invoke = vi.fn();
  const working = vi.fn();
  const live = vi.fn();
  let admission: () => Promise<void>;
  beforeEach(async () => {
    f = await publicationFixture(inject("databaseUrl"));
    userId = `accounts-${newUuidV7()}`;
    await f.db.insert(schema.user).values({
      id: userId,
      name: "Actor",
      email: `${userId}@example.invalid`,
    });
    await f.db
      .insert(schema.workspaceMembers)
      .values({ workspaceId: f.workspaceId, userId, role: "owner" });
    await f.db
      .update(schema.projects)
      .set({ accountsEnabled: true })
      .where(eq(schema.projects.id, f.projectId));
    invoke.mockReset().mockResolvedValue({
      state: "available",
      recovery: { state: "ready", version: 0 },
    });
    const target: AccountSelection = {
      target: { identity: "working-generation-1", invoke },
    };
    working.mockReset().mockResolvedValue(target);
    live
      .mockReset()
      .mockReturnValue({ target: { identity: "live-candidate-1", invoke } });
    admission = async () => {};
    targets = new AuthorizedAccountTargets(
      async (action) => action(f.db),
      DEFAULT_QUOTA_POLICY.projects,
      { working, live },
      {
        accountId: f.provider.accountId,
        namespace: f.provider.namespace,
        appsDomain: "apps.vibeeasy.dev",
      },
    );
    service = new ProjectAccountsService(targets, {
      withProjectLease: async (_id, action) => {
        await admission();
        return action({
          signal: new AbortController().signal,
          current: async () => 0,
          advance: async () => 1,
          effect: async (_kind, run) => run(),
          rejectSettled: (error) => {
            throw error;
          },
        });
      },
    });
  });
  afterEach(async () => {
    await f.db.delete(schema.user).where(eq(schema.user.id, userId));
    await f.cleanup();
  });
  const inspect = (target: "working" | "live" = "working") =>
    service.inspect({ userId }, formatProjectId(f.projectId), target);
  const create = () =>
    service.create({ userId }, formatProjectId(f.projectId), "working", input);

  it("independently enforces membership/archive/capability, with zero runtime contact for ineligible Projects", async () => {
    await expect(
      service.inspect(
        { userId: "stranger" },
        formatProjectId(f.projectId),
        "working",
      ),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    await f.db
      .update(schema.projects)
      .set({ archivedAt: new Date() })
      .where(eq(schema.projects.id, f.projectId));
    await expect(inspect()).rejects.toMatchObject({ code: "project.archived" });
    expect(working).not.toHaveBeenCalled();
    await f.db
      .update(schema.projects)
      .set({ archivedAt: null, accountsEnabled: false })
      .where(eq(schema.projects.id, f.projectId));
    expect(await inspect()).toMatchObject({
      capability: false,
      state: "unavailable",
      reason: "accounts_disabled",
    });
    expect((await create()).state).toBe("unavailable");
    await f.db
      .update(schema.projects)
      .set({ accountsEnabled: true, databaseEnabled: false })
      .where(eq(schema.projects.id, f.projectId));
    expect(await inspect()).toMatchObject({ reason: "database_absent" });
    expect(working).not.toHaveBeenCalled();
    expect(live).not.toHaveBeenCalled();
  });
  it("reauthorizes after queued admission before runtime access", async () => {
    admission = async () => {
      await f.db
        .delete(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, userId));
    };
    await expect(create()).rejects.toMatchObject({
      code: "workspace.not_found",
    });
    expect(working).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it("reports cold Working and unpublished Live without provisioning or claiming zero users", async () => {
    working.mockResolvedValue({ reason: "not_ready" });
    expect(await inspect()).toMatchObject({
      state: "unavailable",
      reason: "not_ready",
    });
    expect(await inspect("live")).toMatchObject({ reason: "not_released" });
    expect(live).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
    expect(await f.candidate()).toBeUndefined();
  });
  it("invokes only the PostgreSQL-confirmed succeeded candidate with its exact owned database", async () => {
    await new DeploymentPublisher(
      f.db,
      f.provider,
      { read: f.read },
      30_000,
      liveAppAuthResolver(
        "0123456789abcdef0123456789abcdef",
        "apps.vibeeasy.dev",
      ),
    ).execute(f.context);
    await f.db
      .update(schema.deployments)
      .set({
        status: "succeeded",
        workerName: (await f.candidate())?.scriptName,
      })
      .where(eq(schema.deployments.id, f.deploymentId));
    await f.db
      .update(schema.projects)
      .set({ activeDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    expect(await inspect("live")).toMatchObject({
      state: "available",
      target: "live",
    });
    expect(live).toHaveBeenCalledWith(
      expect.objectContaining({ id: f.projectId }),
      (await f.candidate())?.scriptName,
      expect.stringMatching(/^https:\/\/prj-.*\.apps\.vibeeasy\.dev$/),
    );
    await f.db
      .update(schema.deploymentCandidates)
      .set({ namespace: "wrong-namespace" })
      .where(eq(schema.deploymentCandidates.deploymentId, f.deploymentId));
    live.mockClear();
    invoke.mockClear();
    expect(await inspect("live")).toMatchObject({ reason: "target_mismatch" });
    expect(live).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it("does not switch a replaced Working generation at invocation", async () => {
    working
      .mockResolvedValueOnce({ target: { identity: "old", invoke } })
      .mockResolvedValue({ target: { identity: "new", invoke } });
    expect((await create()).state).toBe("unknown");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("observes status without mutation admission or recovery", async () => {
    admission = async () => {
      throw new Error("Status must not acquire a lease");
    };
    expect(await inspect()).toMatchObject({ state: "available" });
    expect(invoke.mock.calls.map((c) => c[0])).toEqual(["status"]);
  });
  it("rejects Live that ceased to be current before dispatch, without selecting another candidate", async () => {
    await new DeploymentPublisher(
      f.db,
      f.provider,
      { read: f.read },
      30_000,
      liveAppAuthResolver(
        "0123456789abcdef0123456789abcdef",
        "apps.vibeeasy.dev",
      ),
    ).execute(f.context);
    await f.db
      .update(schema.deployments)
      .set({
        status: "succeeded",
        workerName: (await f.candidate())?.scriptName,
      })
      .where(eq(schema.deployments.id, f.deploymentId));
    await f.db
      .update(schema.projects)
      .set({ activeDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    const authorize = targets.authorize.bind(targets);
    let checks = 0;
    vi.spyOn(targets, "authorize").mockImplementation(async (...args) => {
      if (++checks === 3)
        await f.db
          .update(schema.projects)
          .set({ activeDeploymentId: null })
          .where(eq(schema.projects.id, f.projectId));
      return authorize(...args);
    });
    const result = await service.create(
      { userId },
      formatProjectId(f.projectId),
      "live",
      input,
    );
    expect(result.state).toBe("unknown");
    expect(invoke).not.toHaveBeenCalled();
    expect(live).toHaveBeenCalledTimes(1);
  });
  it("preserves exact password bytes, inspects a committed-then-lost create, and never equates same-email identity with password proof", async () => {
    invoke
      .mockRejectedValueOnce(new Error(`lost body ${password}`))
      .mockResolvedValue({
        state: "created",
        user: { id: newUuidV7(), email: "first@example.com" },
        recovery: { state: "ready", version: 0 },
      });
    const result = await create();
    expect(result).toMatchObject({
      state: "unknown",
      status: { state: "created", email: "first@example.com" },
    });
    expect(invoke.mock.calls.map((c) => c[0])).toEqual(["create", "status"]);
    expect(invoke.mock.calls[0]?.[1]).toEqual({
      email: "first@example.com",
      name: "First 人",
      password,
    });
    expect(JSON.stringify(result)).not.toContain(password);
    expect(ProjectAccountOperationSchema.safeParse(result).success).toBe(true);
  });
  it("keeps lost resets unknown after ready-version inspection and never accepts caller-selected users", async () => {
    await expect(
      service.reset({ userId }, formatProjectId(f.projectId), "working", {
        password,
        expected_version: 0,
        userId: "other",
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    invoke.mockRejectedValueOnce(new Error(password)).mockResolvedValue({
      state: "created",
      user: { id: newUuidV7(), email: "first@example.com" },
      recovery: { state: "ready", version: 1 },
    });
    const result = await service.reset(
      { userId },
      formatProjectId(f.projectId),
      "working",
      { password, expected_version: 0 },
    );
    expect(result.state).toBe("unknown");
    expect(invoke.mock.calls.map((c) => c[0])).toEqual(["reset", "status"]);
    expect(JSON.stringify(result)).not.toContain(password);
  });
  it("returns exact App acknowledgements and preserves concurrent App conflicts", async () => {
    invoke.mockResolvedValueOnce({
      state: "created",
      user: { id: newUuidV7(), email: "first@example.com" },
    });
    expect((await create()).state).toBe("created");
    invoke
      .mockResolvedValueOnce({ state: "reset", version: 1 })
      .mockResolvedValueOnce({ state: "conflict" });
    const results = await Promise.all(
      [0, 1].map(() =>
        service.reset({ userId }, formatProjectId(f.projectId), "working", {
          password,
          expected_version: 0,
        }),
      ),
    );
    expect(results.map((r) => r.state)).toEqual(["reset", "conflict"]);
  });
  it("composes the dashboard BFF with the independently authorized Platform and PostgreSQL path", async () => {
    const dashboard = "https://dashboard.test";
    const session = "__Secure-better-auth.session_token=valid";
    const auth = vi.fn(async (request: Request) =>
      Response.json(
        request.headers.get("Cookie") === session
          ? { user: { id: userId } }
          : null,
      ),
    );
    const env = {
      AUTH: { fetch: auth },
      BETTER_AUTH_URL: "https://auth.test",
      DASHBOARD_URL: dashboard,
    } as unknown as Env;
    const app = new Hono<AppBindings>();
    app.onError((error) => restError(error));
    app.route(
      "/v1/control-panel",
      createProjectAccountsHttp(() => service),
    );
    const fetch = vi.fn(async (request: Request) => app.fetch(request, env));
    const bff = {
      DASHBOARD_URL: dashboard,
      PLATFORM_URL: "https://platform.test",
      PREVIEW_BASE_HOST: "preview.test",
      PLATFORM: { fetch },
      ASSETS: { fetch: async () => new Response(null) },
    };
    const path = `${dashboard}/api/projects/${formatProjectId(f.projectId)}/accounts/working`;
    const headers = {
      Origin: dashboard,
      Cookie: `${session}; unrelated=secret`,
      "Content-Type": "application/json",
    };
    const status = await handleControlPanel(
      new Request(path, { headers }),
      bff,
    );
    expect(await status.json()).toMatchObject({
      target: "working",
      state: "available",
    });
    invoke.mockResolvedValueOnce({
      state: "created",
      user: { id: newUuidV7(), email: "first@example.com" },
    });
    const created = await handleControlPanel(
      new Request(`${path}/first-user`, {
        method: "POST",
        headers,
        body: JSON.stringify(input),
      }),
      bff,
    );
    expect(created.status).toBe(204);
    expect(await created.text()).toBe("");
    expect(invoke.mock.calls.at(-1)?.[1]).toEqual({
      email: "first@example.com",
      name: "First 人",
      password,
    });
    await f.db
      .delete(schema.workspaceMembers)
      .where(eq(schema.workspaceMembers.userId, userId));
    invoke.mockClear();
    const denied = await handleControlPanel(
      new Request(`${path}/reset-password`, {
        method: "POST",
        headers,
        body: JSON.stringify({ password, expected_version: 0 }),
      }),
      bff,
    );
    expect(denied.status).toBe(404);
    expect(invoke).not.toHaveBeenCalled();
    expect(
      auth.mock.calls.every(
        ([request]) => request.headers.get("Cookie") === session,
      ),
    ).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("requires an independently verified human cookie session on the exact private route", async () => {
    const auth = vi.fn(async (request: Request) =>
      Response.json(
        request.headers.get("cookie") === "session=valid"
          ? { user: { id: userId } }
          : null,
      ),
    );
    const env = {
      AUTH: { fetch: auth },
      BETTER_AUTH_URL: "https://auth.test",
      DASHBOARD_URL: "https://dashboard.test",
    } as unknown as Env;
    const app = new Hono<AppBindings>();
    app.onError((error) => restError(error));
    app.route(
      "/v1/control-panel",
      createProjectAccountsHttp(() => service),
    );
    const url = `https://platform.test/v1/control-panel/projects/${formatProjectId(f.projectId)}/accounts/working`;
    const send = (path = "", init?: RequestInit) =>
      app.request(url + path, init, env);
    expect(
      (await send("", { headers: { Authorization: "Bearer forged" } })).status,
    ).toBe(401);
    expect(auth).not.toHaveBeenCalled();
    const status = await send("", {
      headers: { Cookie: "session=valid", Authorization: "Bearer ignored" },
    });
    expect(status.status).toBe(200);
    expect(status.headers.get("Cache-Control")).toBe("no-store");
    expect(auth.mock.calls.at(-1)?.[0].headers.has("authorization")).toBe(
      false,
    );
    const headers = {
      Cookie: "session=valid",
      Origin: "https://dashboard.test",
      "Content-Type": "application/json",
    };
    expect(
      (
        await send("/first-user", {
          method: "POST",
          headers: { ...headers, Origin: "https://evil.test" },
          body: JSON.stringify(input),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await send("/first-user", {
          method: "POST",
          headers,
          body: JSON.stringify({ ...input, origin: "https://evil.test" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send("/first-user", {
          method: "POST",
          headers,
          body: JSON.stringify({ password: "x".repeat(5000) }),
        })
      ).status,
    ).toBe(400);
    invoke.mockResolvedValue({
      state: "created",
      user: { id: newUuidV7(), email: "first@example.com" },
    });
    for (const target of ["evil", "WORKING", "%77orking"]) {
      expect(
        (
          await app.request(
            url.replace("/working", `/${target}`),
            { headers },
            env,
          )
        ).status,
      ).toBe(400);
    }
    for (const body of [
      { ...input, password: "short" },
      { ...input, name: "bad\u0000name" },
      { ...input, email: "invalid" },
      { ...input, userId: "forged" },
    ])
      expect(
        (
          await send("/first-user", {
            method: "POST",
            headers,
            body: JSON.stringify(body),
          })
        ).status,
      ).toBe(400);
    for (const body of [
      { password, expected_version: -1 },
      { password, expected_version: Number.MAX_SAFE_INTEGER },
      { password, expected_version: 0, userId: "forged" },
    ])
      expect(
        (
          await send("/reset-password", {
            method: "POST",
            headers,
            body: JSON.stringify(body),
          })
        ).status,
      ).toBe(400);
    const created = await send("/first-user", {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    });
    expect(created.status).toBe(200);
    expect(created.headers.get("Set-Cookie")).toBeNull();
    expect(await created.text()).not.toContain(password);
  });
});
