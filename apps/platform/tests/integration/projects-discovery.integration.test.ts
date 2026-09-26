import {
  encodeProjectsCursor,
  formatProjectId,
  newUuidV7,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { ProjectsService } from "../../src/projects/service.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

describe("natural project discovery, search, and activity ordering (PostgreSQL)", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });

  const user1 = { id: `user-1-${newUuidV7()}` };
  const user2 = { id: `user-2-${newUuidV7()}` };
  const workspace1Id = newUuidV7();
  const workspace2Id = newUuidV7();

  const github = {
    ensureRepository: vi.fn(async (projectId: string, _name: string) => ({
      id: 12345,
      fullName: `vibeeasy/project-${projectId}`,
      mainSha: "a".repeat(40),
      developmentSha: "a".repeat(40),
    })),
  };

  const service = new ProjectsService(db, github);

  beforeAll(async () => {
    // Seed User 1 & Personal Workspace 1
    await db.insert(schema.user).values({
      id: user1.id,
      name: "User One",
      email: `${user1.id}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspace1Id,
      name: "Workspace One",
      slug: `workspace-${user1.id}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: workspace1Id,
      userId: user1.id,
      role: "owner",
    });

    // Seed User 2 & Personal Workspace 2
    await db.insert(schema.user).values({
      id: user2.id,
      name: "User Two",
      email: `${user2.id}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspace2Id,
      name: "Workspace Two",
      slug: `workspace-${user2.id}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: workspace2Id,
      userId: user2.id,
      role: "owner",
    });
  });

  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspace1Id));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspace2Id));
    await db.delete(schema.user).where(eq(schema.user.id, user1.id));
    await db.delete(schema.user).where(eq(schema.user.id, user2.id));
    await db.$client.end();
  });

  it("resolves personal workspace server-side without workspace input and isolates users", async () => {
    // Create projects in workspace 1
    const project1Id = newUuidV7();
    const project2Id = newUuidV7();
    await db.insert(schema.projects).values([
      {
        id: project1Id,
        workspaceId: workspace1Id,
        name: "User 1 Project A",
        slug: "user-1-project-a",
        lastActivityAt: new Date(Date.now() - 2000),
      },
      {
        id: project2Id,
        workspaceId: workspace1Id,
        name: "User 1 Project B",
        slug: "user-1-project-b",
        lastActivityAt: new Date(Date.now() - 1000),
      },
    ]);

    // Create project in workspace 2
    const project3Id = newUuidV7();
    await db.insert(schema.projects).values({
      id: project3Id,
      workspaceId: workspace2Id,
      name: "User 2 Project",
      slug: "user-2-project",
      lastActivityAt: new Date(),
    });

    // User 1 lists without workspace input
    const user1List = await service.list({ userId: user1.id });
    expect(user1List.projects.map((p) => p.id)).toEqual([
      formatProjectId(project2Id),
      formatProjectId(project1Id),
    ]);

    // User 2 lists without workspace input
    const user2List = await service.list({ userId: user2.id });
    expect(user2List.projects.map((p) => p.id)).toEqual([
      formatProjectId(project3Id),
    ]);

    // Unknown user throws workspace.not_found
    await expect(
      service.list({ userId: "non-existent-user" }),
    ).rejects.toMatchObject({
      code: "workspace.not_found",
    });
  });

  it("public summaries omit workspace, provider, and internal identities", async () => {
    const list = await service.list({ userId: user1.id });
    expect(list.projects.length).toBeGreaterThan(0);

    for (const project of list.projects) {
      expect(project.id).toMatch(/^prj_[0-9a-z]{26}$/);
      expect(project.object).toBe("project");
      expect(typeof project.name).toBe("string");
      expect(typeof project.slug).toBe("string");
      expect(typeof project.created_at).toBe("string");
      expect(typeof project.updated_at).toBe("string");
      expect(typeof project.last_activity_at).toBe("string");

      // Verify no leaked internal or provider properties
      expect((project as Record<string, unknown>).workspace_id).toBeUndefined();
      expect((project as Record<string, unknown>).workspaceId).toBeUndefined();
      expect(
        (project as Record<string, unknown>).providerRepositoryNumber,
      ).toBeUndefined();
      expect((project as Record<string, unknown>).fullName).toBeUndefined();
    }
  });

  it("performs deterministic equal-timestamp keyset pagination with unique tie-breaking", async () => {
    // Insert 5 projects with identical lastActivityAt
    const fixedTime = new Date("2026-05-01T12:00:00.000Z");
    const testProjectIds = [
      newUuidV7(),
      newUuidV7(),
      newUuidV7(),
      newUuidV7(),
      newUuidV7(),
    ].sort(); // sorted ascending

    for (let i = 0; i < testProjectIds.length; i++) {
      await db.insert(schema.projects).values({
        id: testProjectIds[i],
        workspaceId: workspace1Id,
        name: `Equal Timestamp Project ${i}`,
        slug: `equal-timestamp-project-${i}`,
        lastActivityAt: fixedTime,
      });
    }

    // Expected order: (last_activity_at DESC, id DESC) -> testProjectIds in reverse
    const expectedIds = [...testProjectIds].reverse().map(formatProjectId);

    // Page 1: limit 2
    const page1 = await service.search(
      { userId: user1.id },
      {
        query: "Equal Timestamp",
        limit: 2,
      },
    );
    expect(page1.projects.length).toBe(2);
    expect(page1.has_more).toBe(true);
    expect(page1.next_cursor).not.toBeNull();
    expect(page1.projects.map((p) => p.id)).toEqual(expectedIds.slice(0, 2));

    expect(page1.next_cursor).toBeDefined();
    const cursor1 = page1.next_cursor ?? "";

    // Page 2: limit 2
    const page2 = await service.search(
      { userId: user1.id },
      {
        query: "Equal Timestamp",
        cursor: cursor1,
        limit: 2,
      },
    );
    expect(page2.projects.length).toBe(2);
    expect(page2.has_more).toBe(true);
    expect(page2.next_cursor).not.toBeNull();
    expect(page2.projects.map((p) => p.id)).toEqual(expectedIds.slice(2, 4));

    expect(page2.next_cursor).toBeDefined();
    const cursor2 = page2.next_cursor ?? "";

    // Page 3: limit 2 -> returns 1 item, no more
    const page3 = await service.search(
      { userId: user1.id },
      {
        query: "Equal Timestamp",
        cursor: cursor2,
        limit: 2,
      },
    );
    expect(page3.projects.length).toBe(1);
    expect(page3.has_more).toBe(false);
    expect(page3.next_cursor).toBeNull();
    expect(page3.projects.map((p) => p.id)).toEqual(expectedIds.slice(4, 5));

    // Combined items: all 5 returned in exact order without duplicates or skips
    const allFetched = [
      ...page1.projects.map((p) => p.id),
      ...page2.projects.map((p) => p.id),
      ...page3.projects.map((p) => p.id),
    ];
    expect(allFetched).toEqual(expectedIds);
  });

  it("enforces pagination bounds and limits before query execution", async () => {
    await expect(
      service.list({ userId: user1.id }, { limit: 0 }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    await expect(
      service.list({ userId: user1.id }, { limit: 101 }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    await expect(
      service.list({ userId: user1.id }, { limit: -1 }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });
  });

  it("validates cursor integrity, size bounds, and query/workspace bindings", async () => {
    // 1. Malformed cursor
    await expect(
      service.list({ userId: user1.id }, { cursor: "not-a-valid-cursor" }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    // 2. Oversized cursor
    await expect(
      service.list({ userId: user1.id }, { cursor: "a".repeat(520) }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    // 3. Cursor for workspace 2 used by user 1
    const foreignCursor = encodeProjectsCursor({
      v: 1,
      w: workspace2Id,
      t: Date.now(),
      id: newUuidV7(),
    });
    await expect(
      service.list({ userId: user1.id }, { cursor: foreignCursor }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    // 4. Cursor for search query "alpha" used for search query "beta"
    const queryCursor = encodeProjectsCursor({
      v: 1,
      w: workspace1Id,
      t: Date.now(),
      id: newUuidV7(),
      q: "alpha",
    });
    await expect(
      service.search(
        { userId: user1.id },
        { query: "beta", cursor: queryCursor },
      ),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });

    // 5. Cursor for search query "alpha" used for plain list
    await expect(
      service.list({ userId: user1.id }, { cursor: queryCursor }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });
  });

  it("executes literal case-insensitive lexical search including %, _, and backslash edge cases", async () => {
    const specialProjects = [
      {
        id: newUuidV7(),
        workspaceId: workspace1Id,
        name: "100% Guaranteed Project",
        slug: "100-percent-guaranteed",
        lastActivityAt: new Date(Date.now() - 5000),
      },
      {
        id: newUuidV7(),
        workspaceId: workspace1Id,
        name: "1000 Reasons Project",
        slug: "1000-reasons-project",
        lastActivityAt: new Date(Date.now() - 4000),
      },
      {
        id: newUuidV7(),
        workspaceId: workspace1Id,
        name: "under_score project",
        slug: "under-score-project",
        lastActivityAt: new Date(Date.now() - 3000),
      },
      {
        id: newUuidV7(),
        workspaceId: workspace1Id,
        name: "under-score project 2",
        slug: "under-score-project-2",
        lastActivityAt: new Date(Date.now() - 2000),
      },
      {
        id: newUuidV7(),
        workspaceId: workspace1Id,
        name: "path\\to\\project",
        slug: "path-to-project",
        lastActivityAt: new Date(Date.now() - 1000),
      },
    ];

    await db.insert(schema.projects).values(specialProjects);

    // Literal "%": must match "100% Guaranteed Project", must NOT match "1000 Reasons Project"
    const percentSearch = await service.search(
      { userId: user1.id },
      { query: "%" },
    );
    expect(percentSearch.projects.map((p) => p.name)).toContain(
      "100% Guaranteed Project",
    );
    expect(percentSearch.projects.map((p) => p.name)).not.toContain(
      "1000 Reasons Project",
    );

    // Literal "100%": must match "100% Guaranteed Project", must NOT match "1000 Reasons Project"
    const hundredPercent = await service.search(
      { userId: user1.id },
      { query: "100%" },
    );
    expect(hundredPercent.projects.map((p) => p.name)).toEqual([
      "100% Guaranteed Project",
    ]);

    // Literal "_": must match "under_score project", must NOT match "under-score project 2"
    const underscoreSearch = await service.search(
      { userId: user1.id },
      { query: "under_score" },
    );
    expect(underscoreSearch.projects.map((p) => p.name)).toEqual([
      "under_score project",
    ]);

    // Literal "\": must match "path\to\project"
    const slashSearch = await service.search(
      { userId: user1.id },
      { query: "path\\to" },
    );
    expect(slashSearch.projects.map((p) => p.name)).toEqual([
      "path\\to\\project",
    ]);

    // Case-insensitivity: "gUaRaNtEeD" matches "100% Guaranteed Project"
    const caseSearch = await service.search(
      { userId: user1.id },
      { query: "gUaRaNtEeD" },
    );
    expect(caseSearch.projects.map((p) => p.name)).toEqual([
      "100% Guaranteed Project",
    ]);

    // Reject empty/whitespace query
    await expect(
      service.search({ userId: user1.id }, { query: "   " }),
    ).rejects.toMatchObject({
      code: "request.validation_failed",
    });
  });

  it("excludes archived projects by default and includes them when requested", async () => {
    const archivedProjectId = newUuidV7();
    await db.insert(schema.projects).values({
      id: archivedProjectId,
      workspaceId: workspace1Id,
      name: "Archived Secret Project",
      slug: "archived-secret-project",
      lastActivityAt: new Date(),
      archivedAt: new Date(),
    });

    // Default list: excluded
    const defaultList = await service.list({ userId: user1.id });
    expect(
      defaultList.projects.some(
        (p) => p.id === formatProjectId(archivedProjectId),
      ),
    ).toBe(false);

    // Default search: excluded
    const defaultSearch = await service.search(
      { userId: user1.id },
      { query: "Archived Secret" },
    );
    expect(defaultSearch.projects).toHaveLength(0);

    // Explicit includeArchived: true in list: included
    const withArchivedList = await service.list(
      { userId: user1.id },
      { includeArchived: true },
    );
    expect(
      withArchivedList.projects.some(
        (p) => p.id === formatProjectId(archivedProjectId),
      ),
    ).toBe(true);

    // Explicit includeArchived: true in search: included
    const withArchivedSearch = await service.search(
      { userId: user1.id },
      { query: "Archived Secret", includeArchived: true },
    );
    expect(withArchivedSearch.projects).toHaveLength(1);
    expect(withArchivedSearch.projects[0].id).toBe(
      formatProjectId(archivedProjectId),
    );
  });

  it("passive list, search, and inspect leave last_activity_at unchanged", async () => {
    const targetId = newUuidV7();
    const fixedActivity = new Date("2026-06-15T10:00:00.000Z");
    await db.insert(schema.projects).values({
      id: targetId,
      workspaceId: workspace1Id,
      name: "Passive Target Project",
      slug: "passive-target-project",
      lastActivityAt: fixedActivity,
    });

    // Passive list
    await service.list({ userId: user1.id });

    // Passive search
    await service.search({ userId: user1.id }, { query: "Passive Target" });

    // Passive get
    await service.get({ userId: user1.id }, formatProjectId(targetId));

    // Verify row in DB is completely untouched
    const [row] = await db
      .select({ lastActivityAt: schema.projects.lastActivityAt })
      .from(schema.projects)
      .where(eq(schema.projects.id, targetId));

    expect(row?.lastActivityAt.getTime()).toBe(fixedActivity.getTime());
  });
});
