import {
  newUuidV7,
  type ProjectResource,
  parseProjectId,
  type WorkspaceInternalId,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
  vi,
} from "vitest";
import { mcpToolError, publicError, restError } from "../../src/errors.js";
import {
  type ProjectEntitlements,
  type ResolveProjectEntitlements,
  resolveIncludedBetaEntitlements,
} from "../../src/projects/entitlements.js";
import { ProjectsService } from "../../src/projects/service.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

describe("Project entitlement admission (real PostgreSQL)", () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let db: ReturnType<typeof createDb>;
  let actor: { userId: string };
  let workspaceId: string;
  let rights: ProjectEntitlements;
  let resolve: ResolveProjectEntitlements;
  const quota = { maxProjectsPerWorkspace: 5 };
  const createInput = (name: string, database_enabled = false) => ({
    name,
    template: "basic",
    database_enabled,
  });
  const service = () => new ProjectsService(db, quota, resolve);

  beforeAll(async () => {
    fixture = await createIsolatedDatabase(inject("databaseUrl"));
    db = createDb(fixture.databaseUrl);
  });
  afterAll(async () => {
    await db?.$client.end();
    await fixture?.dispose();
  });
  beforeEach(async () => {
    actor = { userId: newUuidV7() };
    workspaceId = newUuidV7();
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Entitlement actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Entitlements", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    rights = await resolveIncludedBetaEntitlements(
      db,
      workspaceId as WorkspaceInternalId,
    );
    resolve = vi.fn(async (_scope, authorizedWorkspaceId) => {
      expect(authorizedWorkspaceId).toBe(workspaceId);
      return rights;
    });
  });

  it("rechecks a stale included catalog and denies an excluded starter without durable effects", async () => {
    const projects = service();
    expect(
      (await projects.creationCatalog(actor)).templates
        .filter((t) => t.availability?.available)
        .map((t) => t.key),
    ).toContain("basic");
    rights = {
      ...rights,
      starters: { ...rights.starters, basic: "not_included" },
    };
    expect(
      (await projects.creationCatalog(actor)).templates
        .filter((t) => t.availability?.available)
        .map((t) => t.key),
    ).not.toContain("basic");
    expect(
      (await projects.creationCatalog(actor)).templates.find(
        (t) => t.key === "basic",
      ),
    ).toMatchObject({
      inclusion: "not_included",
      availability: { available: false, reason: "not_included" },
    });
    await expect(
      projects.create(actor, createInput("Excluded premium fixture")),
    ).rejects.toMatchObject({ code: "project.entitlement_required" });
    expect(
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.workspaceId, workspaceId)),
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(schema.idempotencyKeys)
        .where(eq(schema.idempotencyKeys.workspaceId, workspaceId)),
    ).toEqual([]);
    expect(await db.select().from(schema.developmentSourceBackups)).toEqual([]);
    expect(await db.select().from(schema.deployments)).toEqual([]);
  });

  it("keeps optional no-DB creation available while gating required DB/accounts and explicit new DB grants", async () => {
    const projects = service();
    rights = { ...rights, database: "not_included" };
    const catalog = await projects.creationCatalog(actor);
    expect(
      catalog.templates
        .filter((t) => t.availability?.available)
        .map((t) => t.key),
    ).toEqual(["basic", "website", "game"]);
    expect(
      catalog.templates.find((t) => t.key === "app")?.availability,
    ).toEqual({ available: false, reason: "required_capability_not_included" });
    expect(
      catalog.templates.every(
        (t) => !t.database.available && !t.database.default_enabled,
      ),
    ).toBe(true);
    await expect(
      projects.create(actor, { name: "Required DB", template: "app" }),
    ).rejects.toMatchObject({ code: "project.entitlement_required" });
    await expect(
      projects.create(actor, createInput("Optional DB denied", true)),
    ).rejects.toMatchObject({ code: "project.entitlement_required" });
    expect(
      (await projects.create(actor, createInput("No DB needed")))
        .database_enabled,
    ).toBe(false);
    rights = { ...rights, database: "included", accounts: "unknown" };
    expect(
      (await projects.creationCatalog(actor)).templates
        .filter((t) => t.availability?.available)
        .map((t) => t.key),
    ).not.toContain("app");
    expect(
      (await projects.creationCatalog(actor)).templates.find(
        (t) => t.key === "app",
      ),
    ).toMatchObject({
      availability: { available: false, reason: "required_capability_unknown" },
      accounts: { supported: true, inclusion: "unknown", available: false },
    });
    await expect(
      projects.create(actor, { name: "Accounts unknown", template: "app" }),
    ).rejects.toMatchObject({ code: "project.entitlement_unknown" });
  });

  it("fails closed for unknown rights and keeps unsupported/unpublished separate from entitlement denial", async () => {
    const projects = service();
    rights = { ...rights, starters: {}, database: "unknown" };
    const catalog = await projects.creationCatalog(actor);
    expect(catalog.templates).toHaveLength(4);
    expect(
      catalog.templates.every(
        (t) =>
          t.availability?.reason === "policy_unknown" &&
          !t.availability.available,
      ),
    ).toBe(true);
    await expect(
      projects.create(actor, createInput("Unknown")),
    ).rejects.toMatchObject({ code: "project.entitlement_unknown" });
    for (const template of ["multiplayer", "non-app-accounts", "unpublished"]) {
      await expect(
        projects.create(actor, { name: template, template }),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    }
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: false })
      .where(eq(schema.projectTemplates.key, "basic"));
    try {
      await expect(
        projects.create(actor, createInput("Disabled starter")),
      ).rejects.toMatchObject({ code: "request.validation_failed" });
    } finally {
      await db
        .update(schema.projectTemplates)
        .set({ createEnabled: true })
        .where(eq(schema.projectTemplates.key, "basic"));
    }
  });

  it("preserves keyed/natural response-loss recovery and existing enabled DB when current rights are unknown", async () => {
    const projects = service();
    const keyed = {
      ...createInput("Keyed response lost", true),
      idempotency_key: newUuidV7(),
    };
    const natural = createInput("Natural response lost", true);
    const first = await projects.create(actor, keyed);
    const second = await projects.create(actor, natural);
    const before = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    rights = { starters: {}, database: "unknown", accounts: "unknown" };
    expect(await projects.create(actor, keyed)).toEqual(first);
    expect(await projects.create(actor, natural)).toEqual(second);
    expect(await projects.enableDatabase(actor, first.id)).toEqual(first);
    expect(await projects.enableDatabase(actor, second.id)).toEqual(second);
    expect(
      await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.workspaceId, workspaceId)),
    ).toEqual(before);
  });

  it("denies DB grants without altering source/pointers/activity and allows convergent included enablement", async () => {
    const projects = service();
    const project = await projects.create(actor, createInput("DB access"));
    const row = () =>
      db.query.projects.findFirst({
        where: eq(schema.projects.id, parseProjectId(project.id)),
      });
    const before = await row();
    for (const database of ["not_included", "unknown"] as const) {
      rights = { ...rights, database };
      await expect(
        projects.enableDatabase(actor, project.id),
      ).rejects.toMatchObject({
        code:
          database === "unknown"
            ? "project.entitlement_unknown"
            : "project.entitlement_required",
      });
      expect(await row()).toEqual(before);
    }
    rights = { ...rights, database: "included" };
    const peerDb = createDb(fixture.databaseUrl);
    const peer = new ProjectsService(peerDb, quota, resolve);
    let first: ProjectResource;
    let second: ProjectResource;
    try {
      [first, second] = await Promise.all([
        projects.enableDatabase(actor, project.id),
        peer.enableDatabase(actor, project.id),
      ]);
    } finally {
      await peerDb.$client.end();
    }
    expect(first.database_enabled).toBe(true);
    expect(second).toEqual(first);
    const enabled = await row();
    expect(enabled?.databaseEnabledAt).toBeInstanceOf(Date);
    expect(enabled?.templateVersionId).toBe(before?.templateVersionId);
    expect(enabled?.currentDevelopmentCheckpointId).toBe(
      before?.currentDevelopmentCheckpointId,
    );
    expect(enabled?.activeDeploymentId).toBe(before?.activeDeploymentId);
  });

  it("authorizes membership and archive state before resolving rights", async () => {
    const projects = service();
    const project = await projects.create(actor, createInput("Private"));
    vi.mocked(resolve).mockClear();
    await expect(
      projects.enableDatabase({ userId: newUuidV7() }, project.id),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    await expect(
      projects.creationCatalog({ userId: newUuidV7() }),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    await expect(
      projects.create({ userId: newUuidV7() }, createInput("Foreign")),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    await projects.archive(actor, project.id);
    await expect(
      projects.enableDatabase(actor, project.id),
    ).rejects.toMatchObject({ code: "project.archived" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it.each(["create", "enable", "archive", "revoke"] as const)(
    "rechecks after a Workspace lock wait (%s)",
    async (operation) => {
      const projects = service();
      const project = await projects.create(
        actor,
        createInput(`Wait ${operation}`),
      );
      const gateDb = createDb(fixture.databaseUrl);
      const contenderDb = createDb(fixture.databaseUrl);
      const gate = gateDb.$client;
      let pending: Promise<unknown> | undefined;
      try {
        await gate.query("BEGIN");
        await gate.query(
          "SELECT id FROM workspaces WHERE id = $1 FOR NO KEY UPDATE",
          [workspaceId],
        );
        const contender = new ProjectsService(contenderDb, quota, resolve);
        pending = (
          operation === "create"
            ? contender.create(actor, createInput("Admission waiting"))
            : contender.enableDatabase(actor, project.id)
        ).catch((error: unknown) => error);
        await expect
          .poll(async () => {
            const result = await db.$client.query(
              "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%\"workspaces\"%for no key update%'",
            );
            return result.rows[0]?.count;
          })
          .toBe(1);
        if (operation === "archive") await projects.archive(actor, project.id);
        else if (operation === "revoke")
          await gate.query(
            "DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2",
            [workspaceId, actor.userId],
          );
        else rights = { ...rights, database: "unknown", starters: {} };
        await gate.query("COMMIT");
        expect(await pending).toMatchObject({
          code:
            operation === "archive"
              ? "project.archived"
              : operation === "revoke"
                ? "workspace.not_found"
                : "project.entitlement_unknown",
        });
        expect(
          (
            await db.query.projects.findFirst({
              where: eq(schema.projects.id, parseProjectId(project.id)),
            })
          )?.databaseEnabled,
        ).toBe(false);
      } finally {
        await gate.query("ROLLBACK");
        await pending;
        await contenderDb.$client.end();
        await gateDb.$client.end();
      }
    },
  );

  it("maps denied and unknown access to identical safe REST/MCP errors with a human dashboard next step", async () => {
    for (const inclusion of ["not_included", "unknown"] as const) {
      rights = { ...rights, starters: { basic: inclusion } };
      const error = await service()
        .create(actor, createInput(`Error ${inclusion}`))
        .catch((error: unknown) => error);
      const safe = publicError(error);
      expect(safe).toMatchObject({
        retry: "after_user_action",
        next_action: "open_dashboard",
      });
      expect(JSON.parse(mcpToolError(error).content[0]?.text ?? "")).toEqual(
        safe,
      );
      const response = restError(error);
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject(safe);
      expect(JSON.stringify(safe)).not.toContain(workspaceId);
    }
  });
});
