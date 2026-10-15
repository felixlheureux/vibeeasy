import type { McpServer } from "@modelcontextprotocol/server";
import {
  newUuidV7,
  type ProjectResource,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import type { VibeEasyError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createMcpToolRunner } from "../../src/mcp/runner.js";
import { createProjectsHttp } from "../../src/projects/http.js";
import { registerProjectsMcpTools } from "../../src/projects/mcp.js";
import { ProjectsService } from "../../src/projects/service.js";

describe("Project rename and retired lifecycle interfaces (PostgreSQL)", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;

  const workspaceId = newUuidV7();
  const actorId = `user-lifecycle-${newUuidV7().slice(-8)}`;
  const otherActorId = `user-other-${newUuidV7().slice(-8)}`;
  const otherWorkspaceId = newUuidV7();

  // This suite retains many lifecycle/recovery fixtures in one Workspace.
  // Capacity boundaries are exercised separately in project-admission.integration.test.ts.
  const service = new ProjectsService(db, {
    maxProjectsPerWorkspace: 100,
  });

  beforeAll(async () => {
    // Primary user and workspace
    await db.insert(schema.user).values({
      id: actorId,
      name: "Lifecycle User",
      email: `${actorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Lifecycle Workspace",
      slug: `workspace-${actorId}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId,
      userId: actorId,
      role: "owner",
    });

    // Other user and workspace for isolation tests
    await db.insert(schema.user).values({
      id: otherActorId,
      name: "Other User",
      email: `${otherActorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: otherWorkspaceId,
      name: "Other Workspace",
      slug: `workspace-${otherActorId}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: otherWorkspaceId,
      userId: otherActorId,
      role: "owner",
    });
  });

  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, otherWorkspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
    await db.delete(schema.user).where(eq(schema.user.id, otherActorId));
    await dbHandle.close();
  });

  describe("Milestone 1 — Rename lifecycle", () => {
    it("renames an active project, updates name and slug, and preserves project/provider identity", async () => {
      const initialName = `Alpha Project ${newUuidV7().slice(-6)}`;
      const created = await service.create(
        { userId: actorId },
        { name: initialName },
      );
      const initialProjectId = created.id;
      const initialActivity = new Date(created.last_activity_at).getTime();

      // Ensure some time passes for timestamp comparison
      await new Promise((resolve) => setTimeout(resolve, 15));

      const newName = `Alpha Renamed ${newUuidV7().slice(-6)}`;
      const renamed = await service.rename({ userId: actorId }, created.id, {
        name: newName,
      });

      expect(renamed.id).toBe(initialProjectId);
      expect(renamed.name).toBe(newName);
      expect(renamed.slug).toBe(
        newName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      );
      expect(new Date(renamed.last_activity_at).getTime()).toBeGreaterThan(
        initialActivity,
      );
      expect(new Date(renamed.updated_at).getTime()).toBeGreaterThan(
        initialActivity,
      );

      // Verify DB persistence
      const [dbRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, parseProjectId(created.id)));
      expect(dbRow?.name).toBe(newName);
      expect(dbRow?.slug).toBe(renamed.slug);
    });

    it("treats renaming to the exact same name and slug as a no-op without bumping activity", async () => {
      const name = `Same Name Project ${newUuidV7().slice(-6)}`;
      const created = await service.create({ userId: actorId }, { name });

      const beforeActivity = created.last_activity_at;
      const beforeUpdated = created.updated_at;

      // Rename to identical name
      const renamed = await service.rename({ userId: actorId }, created.id, {
        name,
      });

      expect(renamed.name).toBe(name);
      expect(renamed.last_activity_at).toBe(beforeActivity);
      expect(renamed.updated_at).toBe(beforeUpdated);
    });

    it("enforces slug uniqueness within the workspace on rename via PostgreSQL", async () => {
      const name1 = `Unique Target One ${newUuidV7().slice(-6)}`;
      const name2 = `Unique Target Two ${newUuidV7().slice(-6)}`;
      await service.create({ userId: actorId }, { name: name1 });
      const project2 = await service.create(
        { userId: actorId },
        { name: name2 },
      );

      // Attempt to rename project2 to project1's name (same workspace)
      await expect(
        service.rename({ userId: actorId }, project2.id, { name: name1 }),
      ).rejects.toMatchObject({
        code: "project.slug_conflict",
      } satisfies Partial<VibeEasyError>);
    });

    it("handles concurrent conflicting rename attempts safely via unique constraint", async () => {
      const p1 = await service.create(
        { userId: actorId },
        { name: `Concurrent Target A ${newUuidV7().slice(-6)}` },
      );
      const p2 = await service.create(
        { userId: actorId },
        { name: `Concurrent Target B ${newUuidV7().slice(-6)}` },
      );

      const contestedName = `Contested Target ${newUuidV7().slice(-6)}`;

      // Execute concurrent renames
      const results = await Promise.allSettled([
        service.rename({ userId: actorId }, p1.id, { name: contestedName }),
        service.rename({ userId: actorId }, p2.id, { name: contestedName }),
      ]);

      const succeeded = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      expect(succeeded).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
        code: "project.slug_conflict",
      });
    });

    it("rejects rename when the actor does not belong to the workspace", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Isolated Project ${newUuidV7().slice(-6)}` },
      );

      await expect(
        service.rename({ userId: otherActorId }, p.id, { name: "Hacked Name" }),
      ).rejects.toMatchObject({
        code: "workspace.not_found",
      });
    });
  });

  describe("REST API lifecycle endpoints", () => {
    const env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
    } as never;

    function createTestApp() {
      const app = new Hono<AppBindings>();
      app.use("*", async (c, next) => {
        c.set("actor" as never, { userId: actorId } as never);
        await next();
      });
      app.route("/v1/projects", createProjectsHttp());
      return app;
    }

    it("PATCH /v1/projects/:projectId renames project", async () => {
      const app = createTestApp();
      const p = await service.create(
        { userId: actorId },
        { name: `REST Rename ${newUuidV7().slice(-6)}` },
      );

      const newName = `REST Renamed ${newUuidV7().slice(-6)}`;
      const res = await app.request(
        `/v1/projects/${p.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: newName }),
        },
        env,
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as ProjectResource;
      expect(body.id).toBe(p.id);
      expect(body.name).toBe(newName);
    });

    it("POST /v1/projects/:projectId/rename renames project", async () => {
      const app = createTestApp();
      const p = await service.create(
        { userId: actorId },
        { name: `REST Post Rename ${newUuidV7().slice(-6)}` },
      );

      const newName = `REST Post Renamed ${newUuidV7().slice(-6)}`;
      const res = await app.request(
        `/v1/projects/${p.id}/rename`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: newName }),
        },
        env,
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as ProjectResource;
      expect(body.id).toBe(p.id);
      expect(body.name).toBe(newName);
    });

    it.each(["archive", "reopen"])(
      "retired %s route returns 404 and preserves the Project row",
      async (action) => {
        const p = await service.create(
          { userId: actorId },
          { name: `Retired ${action} ${newUuidV7().slice(-6)}` },
        );
        const before = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, parseProjectId(p.id)));
        const res = await createTestApp().request(
          `/v1/projects/${p.id}/${action}`,
          { method: "POST" },
          env,
        );
        expect(res.status).toBe(404);
        expect(
          await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, parseProjectId(p.id))),
        ).toEqual(before);
        const read = await createTestApp().request(
          `/v1/projects/${p.id}`,
          {},
          env,
        );
        expect(read.status).toBe(200);
        expect(await read.json()).not.toHaveProperty("archived_at");
      },
    );
  });

  describe("MCP tool execution parity", () => {
    it("executes retained rename and omits retired tools", async () => {
      const registeredTools = new Map<
        string,
        {
          handler: (args: unknown) => Promise<unknown>;
        }
      >();

      const fakeMcpServer = {
        registerTool: (
          name: string,
          _config: unknown,
          handler: (args: unknown) => Promise<unknown>,
        ) => {
          registeredTools.set(name, { handler });
        },
      } as unknown as McpServer;

      const runner = createMcpToolRunner(new Set(["projects:write"]), {
        capture: vi.fn(() => "err-id"),
      } as never);

      registerProjectsMcpTools(
        fakeMcpServer,
        service,
        { userId: actorId },
        runner,
      );

      const p = await service.create(
        { userId: actorId },
        { name: `MCP Lifecycle ${newUuidV7().slice(-6)}` },
      );

      // Rename via MCP tool
      const renameTool = registeredTools.get("projects.rename");
      expect(renameTool).toBeDefined();
      if (!renameTool) throw new Error("Rename tool missing");
      const renameRes = (await renameTool.handler({
        project_id: p.id,
        name: "MCP Renamed",
      })) as { structuredContent: ProjectResource };
      expect(renameRes.structuredContent.name).toBe("MCP Renamed");

      expect(registeredTools.has("projects.archive")).toBe(false);
      expect(registeredTools.has("projects.reopen")).toBe(false);
    });
  });
});
