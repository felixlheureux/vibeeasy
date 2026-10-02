import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";
import {
  formatProjectId,
  formatWorkspaceId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createDb, type Database, schema } from "@vibeeasy/db";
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
import { mcpToolError, restError, VibeEasyError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createMcpToolRunner } from "../../src/mcp/runner.js";
import { Telemetry } from "../../src/observability.js";
import { createProjectsHttp } from "../../src/projects/http.js";
import { registerProjectsMcpTools } from "../../src/projects/mcp.js";
import { ProjectsService } from "../../src/projects/service.js";

// Only the external provisioning port is replaced; REST uses its real service/DB path.
const provider = vi.hoisted(() => ({ ensureRepository: vi.fn() }));
vi.mock("../../src/github/client.js", () => ({
  createGitHubClient: () => provider,
}));

describe("Project creation admission (PostgreSQL)", () => {
  let db: Database;
  let workspaceId: string;
  let actor: { userId: string };
  let connections: Database[];

  function connection() {
    const handle = createDb({
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
    });
    connections.push(handle);
    return handle;
  }
  function service(handle = db, limit = 2) {
    return new ProjectsService(handle, provider, {
      maxProjectsPerWorkspace: limit,
    });
  }
  async function projects() {
    return db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
  }

  beforeEach(async () => {
    connections = [];
    db = connection();
    workspaceId = newUuidV7();
    actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Quota actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Quota workspace", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    provider.ensureRepository
      .mockReset()
      .mockImplementation(async (projectId: string) => ({
        id: Number.parseInt(projectId.replaceAll("-", "").slice(-10), 16),
        fullName: `fixture/project-${projectId}`,
        mainSha: "a".repeat(40),
        developmentSha: "a".repeat(40),
      }));
  });
  afterEach(async () => {
    try {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await db.delete(schema.user).where(eq(schema.user.id, actor.userId));
    } finally {
      await Promise.all(connections.map((handle) => handle.$client.end()));
    }
  });

  it("admits under cap, denies at cap without provisioning, and preserves safe REST/MCP error semantics", async () => {
    await service().create(actor, { name: "First project" });
    expect(provider.ensureRepository).toHaveBeenCalledWith(
      expect.any(String),
      "First project",
      "vibeeasy/starter",
    );
    await service().create(actor, { name: "Second project" });
    provider.ensureRepository.mockClear();
    const error = await service()
      .create(actor, { name: "Denied project" })
      .catch((error: unknown) => error);
    expect(error).toBeInstanceOf(VibeEasyError);
    expect(error).toMatchObject({
      code: "project.quota_exceeded",
      safeDetails: { limit: 2 },
      definition: { reporting: "expected" },
    });
    expect(provider.ensureRepository).not.toHaveBeenCalled();
    expect(await projects()).toHaveLength(2);

    const app = new Hono<AppBindings>();
    app.use("*", async (c, next) => {
      c.set("actor" as never, actor as never);
      await next();
    });
    app.onError((error) => restError(error));
    app.route("/v1/projects", createProjectsHttp());
    const response = await app.request(
      "/v1/projects",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "REST denied" }),
      },
      {
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
        VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE: "2",
      },
    );
    expect(response.status).toBe(409);
    const { status, type, ...rest } = (await response.json()) as Record<
      string,
      unknown
    >;
    expect(status).toBe(409);
    expect(type).toBe("https://vibeeasy.dev/problems/project.quota_exceeded");
    expect(rest).toEqual(
      JSON.parse(mcpToolError(error).content[0]?.text ?? "null"),
    );
    expect(rest).toMatchObject({
      details: { limit: 2 },
      retry: "after_user_action",
      next_action: "use_existing_project",
    });
    expect(JSON.stringify(rest)).not.toContain(workspaceId);
    const server = new McpServer({ name: "admission-test", version: "1.0.0" });
    const client = new Client({ name: "admission-test", version: "1.0.0" });
    registerProjectsMcpTools(
      server,
      service(),
      actor,
      createMcpToolRunner(
        new Set(["projects:write"]),
        new Telemetry(
          {
            service: "platform",
            environment: "test",
            release: "test",
            trace_id: newUuidV7(),
          },
          {},
          { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
        ),
      ),
    );
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const result = await client.callTool({
        name: "projects.create",
        arguments: { name: "MCP denied" },
      });
      expect(result.isError).toBe(true);
      const content = result.content as { type: string; text: string }[];
      const { error_id: _errorId, ...mcp } = JSON.parse(
        content[0]?.text ?? "null",
      );
      expect(mcp).toEqual(rest);
    } finally {
      await client.close();
      await server.close();
    }
    expect(provider.ensureRepository).not.toHaveBeenCalled();
  });

  it.each(["distinct", "same"])(
    "serializes %s intents at limit-1 across independent DB connections",
    async (kind) => {
      await service().create(actor, { name: "Existing project" });
      provider.ensureRepository.mockClear();
      const clients = Array.from({ length: 4 }, () => connection());
      const pids = await Promise.all(
        clients.map(async (client) => {
          const { rows } = await client.$client.query<{ pid: number }>(
            "select pg_backend_pid() as pid",
          );
          return rows[0]?.pid;
        }),
      );
      const fixtureName = `admission_${workspaceId.replaceAll("-", "")}`;
      const lockKey = 79;
      // Database barrier after the capacity read: without the admission lock every
      // request reaches this trigger with the same stale count, proving the race.
      await db.$client.query(`create function ${fixtureName}() returns trigger language plpgsql as $$
      begin perform pg_advisory_xact_lock(${lockKey}, 0); return new; end $$`);
      await db.$client.query(`create trigger ${fixtureName} before insert on projects
      for each row when (new.workspace_id = '${workspaceId}'::uuid) execute function ${fixtureName}()`);
      await db.$client.query("select pg_advisory_lock($1, 0)", [lockKey]);
      const results = Promise.allSettled(
        clients.map((client, i) =>
          service(client).create(actor, {
            name: `Concurrent ${kind === "same" ? 0 : i}`,
          }),
        ),
      );
      try {
        await expect
          .poll(async () => {
            const { rows } = await db.$client.query<{ count: number }>(
              "select count(*)::int as count from pg_stat_activity where pid = any($1::int[]) and wait_event_type = 'Lock'",
              [pids],
            );
            return rows[0]?.count;
          })
          .toBe(clients.length);
      } finally {
        await db.$client.query("select pg_advisory_unlock($1, 0)", [lockKey]);
        await results;
        await db.$client.query(`drop trigger ${fixtureName} on projects`);
        await db.$client.query(`drop function ${fixtureName}()`);
      }
      const outcomes = await results;
      expect(
        outcomes.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(kind === "same" ? clients.length : 1);
      for (const result of outcomes) {
        if (result.status === "rejected")
          expect(result.reason).toMatchObject({
            code: "project.quota_exceeded",
          });
      }
      expect(await projects()).toHaveLength(2);
      expect(provider.ensureRepository).toHaveBeenCalledTimes(
        kind === "same" ? clients.length : 1,
      );
    },
  );

  it("recovers one concurrent natural intent and keyed replay at/above capacity after provider failure", async () => {
    provider.ensureRepository.mockRejectedValueOnce(
      new Error("Provider response lost"),
    );
    const input = {
      name: "Recover project",
      idempotency_key: "recover-intent",
    };
    await expect(service().create(actor, input)).rejects.toThrow(
      "Provider response lost",
    );
    const [intent] = await projects();
    await service().create(actor, { name: "Other project" });
    const results = await Promise.all(
      Array.from({ length: 3 }, (_, i) =>
        service(connection(), 1).create(
          actor,
          i === 0 ? input : { name: input.name },
        ),
      ),
    );
    expect(new Set(results.map((project) => project.id))).toEqual(
      new Set([formatProjectId(intent?.id ?? "missing intent")]),
    );
    expect(await projects()).toHaveLength(2);
    await expect(
      service().create(actor, { ...input, name: "Different intent" }),
    ).rejects.toMatchObject({ code: "request.idempotency_conflict" });
  });

  it("holds no DB transaction or workspace admission lock during provider work", async () => {
    const observer = connection();
    provider.ensureRepository.mockImplementationOnce(
      async (projectId: string) => {
        const { rows } = await observer.$client.query(
          "select id from projects where id = $1",
          [projectId],
        );
        expect(rows).toHaveLength(1); // Intent is committed, visible to a different connection.
        await observer.transaction(async (tx) => {
          await tx
            .select()
            .from(schema.workspaces)
            .where(eq(schema.workspaces.id, workspaceId))
            .for("update", { noWait: true });
        });
        return {
          id: 1,
          fullName: "fixture/committed",
          mainSha: "a".repeat(40),
          developmentSha: "a".repeat(40),
        };
      },
    );
    await service().create(actor, { name: "Committed project" });
  });

  it("rolls back an inserted intent and releases admission when persistence fails", async () => {
    const fixtureName = `rollback_${workspaceId.replaceAll("-", "")}`;
    await db.$client.query(`create function ${fixtureName}() returns trigger language plpgsql as $$
      begin raise exception 'injected persistence failure'; end $$`);
    await db.$client.query(`create trigger ${fixtureName} after insert on projects
      for each row when (new.workspace_id = '${workspaceId}'::uuid) execute function ${fixtureName}()`);
    try {
      await expect(
        service(db, 1).create(actor, { name: "Rollback project" }),
      ).rejects.toThrow();
      expect(await projects()).toHaveLength(0);
      expect(provider.ensureRepository).not.toHaveBeenCalled();
    } finally {
      await db.$client.query(`drop trigger ${fixtureName} on projects`);
      await db.$client.query(`drop function ${fixtureName}()`);
    }
    await service(connection(), 1).create(actor, { name: "Rollback project" });
    expect(await projects()).toHaveLength(1);
  });

  it("counts archived projects during archive/create races and allows reopening at capacity", async () => {
    const project = await service(db, 1).create(actor, {
      name: "Archive project",
    });
    provider.ensureRepository.mockClear();
    const results = await Promise.allSettled([
      service(connection(), 1).archive(actor, project.id),
      service(connection(), 1).create(actor, { name: "New project" }),
    ]);
    expect(results[0]?.status).toBe("fulfilled");
    expect(results[1]).toMatchObject({
      status: "rejected",
      reason: { code: "project.quota_exceeded" },
    });
    await expect(
      service(db, 1).create(actor, { name: "Archive project" }),
    ).rejects.toMatchObject({ code: "project.slug_conflict" });
    await expect(
      service(db, 1).create(actor, { name: "Another project" }),
    ).rejects.toMatchObject({ code: "project.quota_exceeded" });
    await service(db, 1).reopen(actor, project.id);
    expect(provider.ensureRepository).not.toHaveBeenCalled();
  });

  it("derives ownership for two actors, ignores internal overrides, and fails closed without membership", async () => {
    await service(db, 1).create(actor, { name: "Full workspace" });
    const member = { userId: newUuidV7() };
    const otherWorkspace = newUuidV7();
    await db.insert(schema.user).values({
      id: member.userId,
      name: "Other actor",
      email: `${member.userId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: otherWorkspace,
      name: "Other workspace",
      slug: otherWorkspace,
    });
    try {
      provider.ensureRepository.mockClear();
      const uninitializedOverride = {
        name: "Uninitialized",
        workspace_id: formatWorkspaceId(workspaceId),
      };
      await expect(
        service().create(member, uninitializedOverride),
      ).rejects.toMatchObject({ code: "workspace.not_found" });
      await expect(
        service().create({ userId: newUuidV7() }, { name: "Unauthorized" }),
      ).rejects.toMatchObject({ code: "workspace.not_found" });
      expect(provider.ensureRepository).not.toHaveBeenCalled();
      await db.insert(schema.workspaceMembers).values({
        workspaceId: otherWorkspace,
        userId: member.userId,
        role: "owner",
      });
      // JavaScript callers bypassing schema validation cannot redirect ownership.
      const override = {
        name: "Independent capacity",
        workspace_id: formatWorkspaceId(workspaceId),
      };
      const created = await service(db, 1).create(member, override);
      const [row] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, parseProjectId(created.id)));
      expect(row?.workspaceId).toBe(otherWorkspace);
      const foreignOverride = {
        ...override,
        workspace_id: formatWorkspaceId(otherWorkspace),
      };
      await expect(
        service(db, 1).create(actor, foreignOverride),
      ).rejects.toMatchObject({ code: "project.quota_exceeded" });
      // A later membership must not replace the existing earliest-membership policy.
      await db.insert(schema.workspaceMembers).values({
        workspaceId: otherWorkspace,
        userId: actor.userId,
        role: "member",
        createdAt: new Date(Date.now() + 1000),
      });
      await expect(
        service(db, 1).create(actor, foreignOverride),
      ).rejects.toMatchObject({ code: "project.quota_exceeded" });
      expect(provider.ensureRepository).toHaveBeenCalledTimes(1);
      expect(await projects()).toHaveLength(1);
    } finally {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, otherWorkspace));
      await db.delete(schema.user).where(eq(schema.user.id, member.userId));
    }
  });

  it("REST rejects retired selectors before side effects and preserves name-only and idempotency header/body precedence", async () => {
    const foreignWorkspaceId = newUuidV7();
    const foreignActorId = newUuidV7();
    await db.insert(schema.user).values({
      id: foreignActorId,
      name: "Foreign REST actor",
      email: `${foreignActorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: foreignWorkspaceId,
      name: "Foreign REST workspace",
      slug: foreignWorkspaceId,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: foreignWorkspaceId,
      userId: foreignActorId,
      role: "owner",
    });
    try {
      const app = new Hono<AppBindings>();
      app.use("*", async (c, next) => {
        c.set("actor" as never, actor as never);
        await next();
      });
      app.onError((error) => restError(error));
      app.route("/v1/projects", createProjectsHttp());
      const create = (body: Record<string, unknown>, key?: string) =>
        app.request(
          "/v1/projects",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(key ? { "Idempotency-Key": key } : {}),
            },
            body: JSON.stringify(body),
          },
          { HYPERDRIVE: { connectionString: inject("databaseUrl") } },
        );
      for (const workspace_id of [
        formatWorkspaceId(workspaceId),
        formatWorkspaceId(foreignWorkspaceId),
        formatWorkspaceId(newUuidV7()),
        "wsp_fabricated",
        "",
        null,
      ]) {
        const response = await create({
          name: "Rejected project",
          workspace_id,
        });
        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({
          code: "request.validation_failed",
          details: { fields: ["workspace_id"] },
        });
      }
      expect(await projects()).toHaveLength(0);
      expect(provider.ensureRepository).not.toHaveBeenCalled();
      const natural = await create({ name: "Natural REST project" });
      expect(natural.status).toBe(201);
      const named = await natural.json();
      expect(named).toMatchObject({ name: "Natural REST project" });
      const headerInput = { name: "Header REST project" };
      const header = await create(headerInput, "header-intent");
      expect(header.status).toBe(201);
      expect(await (await create(headerInput, "header-intent")).json()).toEqual(
        await header.json(),
      );
      const bodyInput = {
        name: "Body REST project",
        idempotency_key: "body-intent",
      };
      const body = await create(bodyInput, "header-intent");
      expect(body.status).toBe(201);
      expect(
        await (await create(bodyInput, "different-header")).json(),
      ).toEqual(await body.json());
      const rows = await projects();
      expect(rows).toHaveLength(3);
      expect(rows.every((row) => row.workspaceId === workspaceId)).toBe(true);
      expect(
        await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.workspaceId, foreignWorkspaceId)),
      ).toHaveLength(0);
    } finally {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, foreignWorkspaceId));
      await db.delete(schema.user).where(eq(schema.user.id, foreignActorId));
    }
  });

  it("stores a template version on intent and keeps it across retries", async () => {
    const templateKey = `test-${newUuidV7().slice(-12)}`;
    const versionId = newUuidV7();
    await db.insert(schema.projectTemplates).values({ key: templateKey });
    await db.insert(schema.projectTemplateVersions).values({
      id: versionId,
      templateKey,
      version: "1",
      sourceRepository: "fixture/another-template",
    });
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: versionId })
      .where(eq(schema.projectTemplates.key, templateKey));
    try {
      provider.ensureRepository.mockClear();
      await expect(
        service().create(actor, { name: "Unknown", template: "missing" }),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
      expect(provider.ensureRepository).not.toHaveBeenCalled();

      const input = {
        name: "Selected project",
        template: templateKey,
        idempotency_key: newUuidV7(),
      };
      await service().create(actor, input);
      const selected = (await projects()).find(
        (row) => row.slug === "selected-project",
      );
      expect(selected?.templateVersionId).toBe(versionId);
      expect(provider.ensureRepository).toHaveBeenCalledWith(
        selected?.id,
        "Selected project",
        "fixture/another-template",
      );
      await expect(
        db
          .update(schema.projectTemplateVersions)
          .set({ sourceRepository: "fixture/changed" })
          .where(eq(schema.projectTemplateVersions.id, versionId)),
      ).rejects.toThrow();
      if (!selected) throw new Error("Selected project missing");
      await expect(
        db
          .update(schema.projects)
          .set({ templateVersionId: "01995b6f-0000-7000-8000-000000000001" })
          .where(eq(schema.projects.id, selected.id)),
      ).rejects.toThrow();
      await expect(
        service().create(actor, { ...input, template: "starter" }),
      ).rejects.toMatchObject({ code: "request.idempotency_conflict" });
      await db
        .update(schema.projectTemplates)
        .set({ activeVersionId: null })
        .where(eq(schema.projectTemplates.key, templateKey));
      await service().create(actor, input);
      await expect(
        service().create(actor, { name: "New project", template: templateKey }),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
      expect(provider.ensureRepository).toHaveBeenCalledTimes(2);
      await expect(
        service().create(actor, {
          name: "Selected project",
          template: "starter",
        }),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    } finally {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await db
        .delete(schema.projectTemplateVersions)
        .where(eq(schema.projectTemplateVersions.id, versionId));
      await db
        .delete(schema.projectTemplates)
        .where(eq(schema.projectTemplates.key, templateKey));
    }
  });
});
