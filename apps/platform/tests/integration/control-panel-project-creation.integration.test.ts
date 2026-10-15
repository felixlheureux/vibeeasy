import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import {
  MAX_PROJECT_CREATION_REQUEST_BYTES,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  type Database,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { handleControlPanel } from "../../../control-panel/src/worker.js";
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { createControlPanelProjectCreation } from "../../src/http/control-panel-project-creation.js";
import { ProjectsService } from "../../src/projects/service.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

const platform = "https://api.example";
const dashboard = "https://dashboard.example";

describe("session-only dashboard Project admission (PostgreSQL)", () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let db: Database;
  let dbHandle: ConnectedDatabaseHandle;
  const actor = { userId: newUuidV7() };
  const workspaceId = newUuidV7();
  const authFetch = vi.fn(async (request: Request) =>
    Response.json(
      request.headers.get("Cookie") === "valid"
        ? { user: { id: actor.userId } }
        : null,
    ),
  );
  const provider = vi.fn(() => {
    throw new Error("unexpected provider/runtime call");
  });
  const app = createControlPanelProjectCreation();
  app.onError(
    (error) =>
      new Response(null, {
        status: error instanceof VibeEasyError ? error.status : 500,
      }),
  );
  let env: Env;
  beforeAll(async () => {
    fixture = await createIsolatedDatabase(inject("databaseUrl"));
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Dashboard creator",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Creation", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    env = {
      HYPERDRIVE: { connectionString: fixture.databaseUrl },
      QUOTA_POLICY: {
        ...DEFAULT_QUOTA_POLICY,
        projects: { maxProjectsPerWorkspace: 100 },
      },
      BETTER_AUTH_URL: "https://auth.example",
      AUTH: { fetch: authFetch },
      PROJECT_SANDBOX: { get: provider, idFromName: provider },
      PROJECT_COORDINATOR: { get: provider },
      DEVELOPMENT_SOURCE_BACKUPS: {
        put: provider,
        get: provider,
        head: provider,
      },
      DEPLOYMENT_WORKFLOW: { create: provider },
    } as unknown as Env;
  });
  afterAll(async () => {
    await dbHandle?.close();
    await fixture?.dispose();
  });

  function create(body: unknown, headers: Record<string, string> = {}) {
    return app.request(
      `${platform}/projects`,
      {
        method: "POST",
        headers: {
          Cookie: "valid",
          Origin: platform,
          "Sec-Fetch-Site": "same-origin",
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify(body),
      },
      env,
    );
  }
  const input = (name: string, database_enabled = false) => ({
    name,
    template: "basic",
    database_enabled,
  });

  it("rejects missing/expired cookies, bearer-only and mixed credentials before admission", async () => {
    for (const headers of [
      { Cookie: "" },
      { Cookie: "", Authorization: "Bearer oauth" },
      { Authorization: "Bearer oauth" },
      { Cookie: "expired" },
    ])
      expect((await create(input("Unauthorized"), headers)).status).toBe(401);
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.slug, "unauthorized"),
      }),
    ).toBeUndefined();
    expect(
      authFetch.mock.calls.every(
        ([request]) => !request.headers.has("Authorization"),
      ),
    ).toBe(true);
  });

  it("rejects cross-origin and same-site mutations before session verification", async () => {
    const calls = authFetch.mock.calls.length;
    for (const headers of [
      { Origin: "https://foreign.example" },
      { "Sec-Fetch-Site": "same-site" },
      { Origin: "" },
    ])
      expect((await create(input("Cross origin"), headers)).status).toBe(403);
    expect(authFetch.mock.calls).toHaveLength(calls);
  });

  it("rejects App DB-off, unknown/omitted fields and invalid types without inserting", async () => {
    for (const body of [
      { name: "Invalid", template: "app", database_enabled: false },
      { name: "Invalid", database_enabled: false },
      { name: "Invalid", template: "basic" },
      { ...input("Invalid"), database_enabled: "true" },
      { ...input("Invalid"), template: "starter" },
      { ...input("Invalid"), idea: "use description" },
      { ...input("Invalid"), description: "a".repeat(2001) },
      { ...input("Invalid"), description: 42 },
      { ...input("Invalid"), accounts_enabled: true },
      { ...input("Invalid"), idempotency_key: "forbidden" },
      { ...input("Invalid"), workspace_id: workspaceId },
    ])
      expect((await create(body)).status).toBe(400);
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.slug, "invalid"),
      }),
    ).toBeUndefined();
    expect(
      (await create(input("Oversized"), { "Content-Type": "text/plain" }))
        .status,
    ).toBe(400);
    expect(
      (
        await create({
          ...input("Oversized"),
          padding: "a".repeat(MAX_PROJECT_CREATION_REQUEST_BYTES + 1),
        })
      ).status,
    ).toBe(400);
  });

  it("bounds streamed bytes independently of Content-Length", async () => {
    const request = new Request(`${platform}/projects`, {
      method: "POST",
      headers: {
        Cookie: "valid",
        Origin: platform,
        "Content-Type": "application/json",
        "Content-Length": "1",
      },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              JSON.stringify({
                ...input("Stream bound"),
                padding: "a".repeat(MAX_PROJECT_CREATION_REQUEST_BYTES + 1),
              }),
            ),
          );
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit);
    expect((await app.request(request, undefined, env)).status).toBe(400);
    expect(
      await db.query.projects.findFirst({
        where: eq(schema.projects.slug, "stream-bound"),
      }),
    ).toBeUndefined();
  });

  it("persists bounded multiline descriptions and returns them through authorized reads", async () => {
    // Worst-case JSON escaping proves the byte ceiling admits the full text bound.
    const description = "\u0001".repeat(2000);
    const response = await create({
      ...input("Saved description"),
      description,
    });
    expect(response.status).toBe(201);
    const project = await response.json();
    expect(project.description).toBe(description);
    const service = new ProjectsService(db);
    expect((await service.get(actor, project.id)).description).toBe(
      description,
    );
    await expect(
      service.get({ userId: newUuidV7() }, project.id),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    expect(
      (await service.search(actor, { query: "Saved description" })).projects[0]
        ?.description,
    ).toBe(description);
    expect(
      (await create({ ...input("Saved description"), description })).status,
    ).toBe(201);
    expect(
      (
        await create({
          ...input("Saved description"),
          description: "different",
        })
      ).status,
    ).toBe(409);
    expect((await service.get(actor, project.id)).description).toBe(
      description,
    );
    const [row] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(project.id)));
    expect(row?.description).toBe(description);
    await expect(
      db
        .update(schema.projects)
        .set({ description: "x".repeat(2001) })
        .where(eq(schema.projects.id, parseProjectId(project.id))),
    ).rejects.toThrow();
    expect(provider).not.toHaveBeenCalled();
  });

  it("rechecks revoked membership after waiting for admission, before insertion", async () => {
    const gateDbHandle = await createConnectedDatabase(fixture.databaseUrl);
    const gateDb = gateDbHandle.db;
    const contenderDbHandle = await createConnectedDatabase(
      fixture.databaseUrl,
    );
    const contenderDb = contenderDbHandle.db;
    const gate = gateDb.$client;
    let pending: Promise<unknown> | undefined;
    try {
      await gate.query("BEGIN");
      await gate.query(
        "SELECT id FROM workspaces WHERE id = $1 FOR NO KEY UPDATE",
        [workspaceId],
      );
      pending = new ProjectsService(contenderDb)
        .create(actor, input("Revocation race"))
        .catch((error) => error);
      // Observe the actual blocked admission query, rather than guessing scheduling.
      await expect
        .poll(async () => {
          const result =
            await db.$client.query(`SELECT count(*)::int AS count FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%"workspaces"%for no key update%'`);
          return result.rows[0]?.count;
        })
        .toBe(1);
      await db
        .delete(schema.workspaceMembers)
        .where(eq(schema.workspaceMembers.userId, actor.userId));
      await gate.query("ROLLBACK");
      expect(await pending).toMatchObject({ code: "workspace.not_found" });
      expect(
        await db.query.projects.findFirst({
          where: eq(schema.projects.slug, "revocation-race"),
        }),
      ).toBeUndefined();
    } finally {
      await gate.query("ROLLBACK");
      await pending;
      await contenderDbHandle.close();
      await gateDbHandle.close();
      await db
        .insert(schema.workspaceMembers)
        .values({ workspaceId, userId: actor.userId, role: "owner" })
        .onConflictDoNothing();
    }
  });

  it("atomically copies immutable policy and initial DB selection with no provider work", async () => {
    for (const template of ["app", "basic", "website", "game"]) {
      for (const enabled of template === "app" ? [true] : [false, true]) {
        const response = await create({
          name: `${template} dashboard ${enabled}`,
          template,
          database_enabled: enabled,
        });
        expect(response.status).toBe(201);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
        const project = await response.json();
        expect(project.database_enabled).toBe(enabled);
        expect(project.description).toBeNull();
        const row = await db.query.projects.findFirst({
          where: eq(schema.projects.id, parseProjectId(project.id)),
        });
        expect(row?.workspaceId).toBe(workspaceId);
        expect(row?.databaseEnabled).toBe(enabled);
        expect(row?.accountsEnabled).toBe(template === "app");
        expect(row?.databaseEnabledAt === null).toBe(!enabled);
      }
    }
    expect(provider).not.toHaveBeenCalled();
  });

  it("recovers a committed lost BFF response through name search and concurrent replay", async () => {
    let loseResponse = true;
    const runtime = {
      DASHBOARD_URL: dashboard,
      PLATFORM_URL: platform,
      ASSETS: { fetch: async () => new Response(null) },
      PLATFORM: {
        fetch: async (request: Request) => {
          const response = await app.request(
            request.url.replace("/v1/control-panel", ""),
            request,
            env,
          );
          if (loseResponse) {
            loseResponse = false;
            expect(response.status).toBe(201);
            await response.body?.cancel();
            throw new Error("lost after commit");
          }
          return response;
        },
      },
    };
    const request = () =>
      new Request(`${dashboard}/api/projects`, {
        method: "POST",
        headers: {
          Origin: dashboard,
          Cookie: "valid",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...input("Lost dashboard response"),
          description: "Saved despite response loss\nContinue building",
        }),
      });
    const lost = await handleControlPanel(request(), runtime);
    expect((await lost.json()).retry).toBe("inspect_first");
    const service = new ProjectsService(db);
    const found = await service.search(actor, {
      query: "Lost dashboard response",
    });
    expect(found.projects).toHaveLength(1);
    expect(found.projects[0]?.description).toBe(
      "Saved despite response loss\nContinue building",
    );
    const replays = await Promise.all([
      handleControlPanel(request(), runtime),
      handleControlPanel(request(), runtime),
    ]);
    for (const response of replays)
      expect(await response.json()).toMatchObject({
        id: found.projects[0]?.id,
        description: "Saved despite response loss\nContinue building",
      });
    expect(
      (await service.search(actor, { query: "Lost dashboard response" }))
        .projects,
    ).toHaveLength(1);
    expect(provider).not.toHaveBeenCalled();
  });
});
