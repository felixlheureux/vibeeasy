import {
  newUuidV7,
  type ProjectResource,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import type { McpServer } from "@modelcontextprotocol/server";
import { DeploymentService } from "../../src/deployments/service.js";
import type { VibeEasyError } from "../../src/errors.js";
import type { AppBindings } from "../../src/http/context.js";
import { createWorkspaceCoordinator } from "../../src/ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../../src/ide/preview-token.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { createMcpToolRunner } from "../../src/mcp/runner.js";
import { createProjectsHttp } from "../../src/projects/http.js";
import { registerProjectsMcpTools } from "../../src/projects/mcp.js";
import { ProjectsService } from "../../src/projects/service.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

describe("Project Rename, Archive, and Reopen Lifecycle (PostgreSQL)", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });

  const workspaceId = newUuidV7();
  const actorId = `user-lifecycle-${newUuidV7().slice(-8)}`;
  const otherActorId = `user-other-${newUuidV7().slice(-8)}`;
  const otherWorkspaceId = newUuidV7();

  const github = {
    ensureRepository: vi.fn(async (projectId: string, _name: string) => ({
      id: Number.parseInt(projectId.replaceAll("-", "").slice(-10), 16),
      fullName: `vibeeasy/project-${projectId}`,
      mainSha: "a".repeat(40),
      developmentSha: "a".repeat(40),
    })),
  };

  // This suite retains many lifecycle/recovery fixtures in one Workspace.
  // Capacity boundaries are exercised separately in project-admission.integration.test.ts.
  const service = new ProjectsService(db, github, {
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
    await db.$client.end();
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

      github.ensureRepository.mockClear();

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

      // Verify repository identity unchanged and zero GitHub calls
      expect(github.ensureRepository).not.toHaveBeenCalled();
      const [repoRow] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, parseProjectId(created.id)));
      expect(repoRow?.fullName).toBe(
        `vibeeasy/project-${parseProjectId(created.id)}`,
      );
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

    it("rejects rename on an archived project with project.archived", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Archived Rename Target ${newUuidV7().slice(-6)}` },
      );
      await service.archive({ userId: actorId }, p.id);

      await expect(
        service.rename({ userId: actorId }, p.id, { name: "New Name" }),
      ).rejects.toMatchObject({
        code: "project.archived",
      } satisfies Partial<VibeEasyError>);
    });
  });

  describe("Milestone 2 — Archive and reopen lifecycle", () => {
    it("archives an active project logically and advances last_activity_at", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Archive Test ${newUuidV7().slice(-6)}` },
      );
      const initialActivity = new Date(p.last_activity_at).getTime();

      await new Promise((resolve) => setTimeout(resolve, 15));
      github.ensureRepository.mockClear();

      const archived = await service.archive({ userId: actorId }, p.id);

      expect(archived.id).toBe(p.id);
      expect(archived.archived_at).toBeDefined();
      expect(new Date(archived.archived_at!).getTime()).toBeGreaterThan(0);
      expect(new Date(archived.last_activity_at).getTime()).toBeGreaterThan(
        initialActivity,
      );

      // Verify no provider calls
      expect(github.ensureRepository).not.toHaveBeenCalled();

      // Verify DB state
      const [dbRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, parseProjectId(p.id)));
      expect(dbRow?.archivedAt).not.toBeNull();
    });

    it("is idempotent on repeated archive calls and does not bump activity", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Idempotent Archive ${newUuidV7().slice(-6)}` },
      );

      const firstArchive = await service.archive({ userId: actorId }, p.id);
      const firstArchivedAt = firstArchive.archived_at;
      const firstActivityAt = firstArchive.last_activity_at;

      await new Promise((resolve) => setTimeout(resolve, 15));

      const secondArchive = await service.archive({ userId: actorId }, p.id);

      expect(secondArchive.archived_at).toBe(firstArchivedAt);
      expect(secondArchive.last_activity_at).toBe(firstActivityAt);
    });

    it("excludes archived projects from default list and search, but allows inspect and include_archived", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Searchable Archive ${newUuidV7().slice(-6)}` },
      );

      // Visible initially
      const listBefore = await service.list({ userId: actorId });
      expect(listBefore.projects.some((item) => item.id === p.id)).toBe(true);

      // Archive it
      await service.archive({ userId: actorId }, p.id);

      // Hidden from default list
      const listAfter = await service.list({ userId: actorId });
      expect(listAfter.projects.some((item) => item.id === p.id)).toBe(false);

      // Hidden from default search
      const searchAfter = await service.search(
        { userId: actorId },
        { query: p.name },
      );
      expect(searchAfter.projects.some((item) => item.id === p.id)).toBe(false);

      // Visible when includeArchived: true
      const listIncluded = await service.list(
        { userId: actorId },
        { includeArchived: true },
      );
      expect(listIncluded.projects.some((item) => item.id === p.id)).toBe(true);

      const searchIncluded = await service.search(
        { userId: actorId },
        { query: p.name, includeArchived: true },
      );
      expect(searchIncluded.projects.some((item) => item.id === p.id)).toBe(
        true,
      );

      // Inspect/get still retrieves the project with archived_at present
      const inspected = await service.get({ userId: actorId }, p.id);
      expect(inspected.id).toBe(p.id);
      expect(inspected.archived_at).toBeDefined();
    });

    it("reopens an archived project logically and restores active status", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Reopen Test ${newUuidV7().slice(-6)}` },
      );
      const archived = await service.archive({ userId: actorId }, p.id);
      const archiveActivity = new Date(archived.last_activity_at).getTime();

      await new Promise((resolve) => setTimeout(resolve, 15));
      github.ensureRepository.mockClear();

      const reopened = await service.reopen({ userId: actorId }, p.id);

      expect(reopened.id).toBe(p.id);
      expect(reopened.archived_at).toBeUndefined();
      expect(new Date(reopened.last_activity_at).getTime()).toBeGreaterThan(
        archiveActivity,
      );

      // Zero provider calls
      expect(github.ensureRepository).not.toHaveBeenCalled();

      // DB check
      const [dbRow] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, parseProjectId(p.id)));
      expect(dbRow?.archivedAt).toBeNull();

      // Reappeared in default list
      const listReopened = await service.list({ userId: actorId });
      expect(listReopened.projects.some((item) => item.id === p.id)).toBe(true);
    });

    it("is idempotent on repeated reopen calls and does not bump activity", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Idempotent Reopen ${newUuidV7().slice(-6)}` },
      );
      await service.archive({ userId: actorId }, p.id);
      const firstReopen = await service.reopen({ userId: actorId }, p.id);

      const firstActivityAt = firstReopen.last_activity_at;
      const firstUpdatedAt = firstReopen.updated_at;

      await new Promise((resolve) => setTimeout(resolve, 15));

      const secondReopen = await service.reopen({ userId: actorId }, p.id);

      expect(secondReopen.archived_at).toBeUndefined();
      expect(secondReopen.last_activity_at).toBe(firstActivityAt);
      expect(secondReopen.updated_at).toBe(firstUpdatedAt);
    });
  });

  describe("Active-project authorization seam", () => {
    it("getAuthorizedActiveProject returns project when active and throws project.archived when archived", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Active Seam Project ${newUuidV7().slice(-6)}` },
      );

      const active = await service.getAuthorizedActiveProject(
        { userId: actorId },
        p.id,
      );
      expect(active.publicId).toBe(p.id);

      await service.archive({ userId: actorId }, p.id);

      await expect(
        service.getAuthorizedActiveProject({ userId: actorId }, p.id),
      ).rejects.toMatchObject({
        code: "project.archived",
      } satisfies Partial<VibeEasyError>);
    });

    it("HeadlessIdeService workspace operations reject archived projects via active seam", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `IDE Archived Project ${newUuidV7().slice(-6)}` },
      );

      const coordinator = createWorkspaceCoordinator({
        getCoordinator: () => ({}) as never,
      });
      const previewIssuer = createPreviewUrlIssuer({
        secret: "test-secret-at-least-32-bytes-long-now",
        previewOrigin: "https://sandbox.vibeeasy.dev",
      });
      const runtime = new CloudflareWorkspaceRuntime({
        getSandbox: vi.fn(),
      } as unknown as WorkspaceManager);

      const ideService = new HeadlessIdeService(
        db,
        service,
        runtime,
        coordinator,
        previewIssuer,
      );

      // Archive project
      await service.archive({ userId: actorId }, p.id);

      // Workspace state should reject
      await expect(
        ideService.state({ userId: actorId }, p.id),
      ).rejects.toMatchObject({
        code: "project.archived",
      } satisfies Partial<VibeEasyError>);

      // Workspace read should reject
      await expect(
        ideService.readText({ userId: actorId }, p.id, {
          path: "src/index.ts",
        }),
      ).rejects.toMatchObject({
        code: "project.archived",
      } satisfies Partial<VibeEasyError>);
    });

    it("DeploymentService rejects deployment creation on archived project via active seam", async () => {
      const p = await service.create(
        { userId: actorId },
        { name: `Deploy Archived Project ${newUuidV7().slice(-6)}` },
      );

      const deploymentService = new DeploymentService(
        db,
        service,
        { verify: vi.fn() },
        { build: vi.fn() },
        { stage: vi.fn(), verify: vi.fn(), activate: vi.fn() },
      );

      await service.archive({ userId: actorId }, p.id);

      await expect(
        deploymentService.create(
          { userId: actorId },
          { project_id: p.id, source_sha: "a".repeat(40) },
          newUuidV7(),
        ),
      ).rejects.toMatchObject({
        code: "project.archived",
      } satisfies Partial<VibeEasyError>);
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

    it("POST /v1/projects/:projectId/archive archives project", async () => {
      const app = createTestApp();
      const p = await service.create(
        { userId: actorId },
        { name: `REST Archive ${newUuidV7().slice(-6)}` },
      );

      const res = await app.request(
        `/v1/projects/${p.id}/archive`,
        {
          method: "POST",
        },
        env,
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as ProjectResource;
      expect(body.id).toBe(p.id);
      expect(body.archived_at).toBeDefined();
    });

    it("POST /v1/projects/:projectId/reopen reopens project", async () => {
      const app = createTestApp();
      const p = await service.create(
        { userId: actorId },
        { name: `REST Reopen ${newUuidV7().slice(-6)}` },
      );
      await service.archive({ userId: actorId }, p.id);

      const res = await app.request(
        `/v1/projects/${p.id}/reopen`,
        {
          method: "POST",
        },
        env,
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as ProjectResource;
      expect(body.id).toBe(p.id);
      expect(body.archived_at).toBeUndefined();
    });
  });

  describe("MCP tool execution parity", () => {
    it("executes projects.rename, projects.archive, and projects.reopen tools", async () => {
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
      const renameRes = (await renameTool!.handler({
        project_id: p.id,
        name: "MCP Renamed",
      })) as { structuredContent: ProjectResource };
      expect(renameRes.structuredContent.name).toBe("MCP Renamed");

      // Archive via MCP tool
      const archiveTool = registeredTools.get("projects.archive");
      expect(archiveTool).toBeDefined();
      const archiveRes = (await archiveTool!.handler({
        project_id: p.id,
      })) as { structuredContent: ProjectResource };
      expect(archiveRes.structuredContent.archived_at).toBeDefined();

      // Reopen via MCP tool
      const reopenTool = registeredTools.get("projects.reopen");
      expect(reopenTool).toBeDefined();
      const reopenRes = (await reopenTool!.handler({
        project_id: p.id,
      })) as { structuredContent: ProjectResource };
      expect(reopenRes.structuredContent.archived_at).toBeUndefined();
    });
  });
});
