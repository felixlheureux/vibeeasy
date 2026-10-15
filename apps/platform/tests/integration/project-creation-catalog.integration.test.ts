import {
  newUuidV7,
  ProjectCreationCatalogSchema,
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
import type { Env } from "../../src/env.js";
import { VibeEasyError } from "../../src/errors.js";
import { createControlPanelProjectCreation } from "../../src/http/control-panel-project-creation.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
} from "../../src/projects/templates/registry.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

describe("Project creation catalog and admission policy (PostgreSQL)", () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let db: Database;
  let dbHandle: ConnectedDatabaseHandle;
  let service: ProjectsService;
  const actor = { userId: newUuidV7() };
  const workspaceId = newUuidV7();

  beforeAll(async () => {
    fixture = await createIsolatedDatabase(inject("databaseUrl"));
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
    service = new ProjectsService(db, { maxProjectsPerWorkspace: 100 });
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Catalog actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Catalog", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
  });
  afterAll(async () => {
    await dbHandle?.close();
    await fixture?.dispose();
  });

  it("projects the four selectable starters with bounded policy and no internal source identity", async () => {
    const catalog = await service.creationCatalog(actor);
    expect(ProjectCreationCatalogSchema.parse(catalog)).toEqual(catalog);
    expect(
      ProjectCreationCatalogSchema.safeParse({
        templates: [...catalog.templates, catalog.templates[0]],
      }).success,
    ).toBe(false);
    expect(
      ProjectCreationCatalogSchema.safeParse({
        templates: [{ ...catalog.templates[0], source_ref: "private" }],
      }).success,
    ).toBe(false);
    expect(catalog.templates.map((entry) => entry.key)).toEqual([
      "app",
      "basic",
      "website",
      "game",
    ]);
    for (const entry of catalog.templates) {
      expect(entry.database).toEqual({
        supported: true,
        inclusion: "included",
        available: true,
        required: entry.key === "app",
        default_enabled: entry.key === "app",
      });
      expect(entry.accounts).toEqual({
        supported: entry.key === "app",
        inclusion: "included",
        available: entry.key === "app",
        required: entry.key === "app",
        default_enabled: entry.key === "app",
        public_signup_default: entry.key === "app" ? "open" : null,
      });
      expect(entry.coming_later).toEqual(
        entry.key === "game" ? ["Multiplayer"] : [],
      );
      expect(Object.keys(entry).sort()).toEqual(
        [
          "key",
          "inclusion",
          "availability",
          "name",
          "description",
          "best_for",
          "technical_details",
          "database",
          "accounts",
          "coming_later",
        ].sort(),
      );
    }
    expect(
      await db.query.projectTemplates.findFirst({
        where: eq(schema.projectTemplates.key, "starter"),
      }),
    ).toBeUndefined();
    expect(
      await db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.templateKey, "starter"),
      }),
    ).toBeUndefined();
    await expect(
      service.creationCatalog({ userId: "unknown" }),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
  });

  it("rejects retired/disabled/inactive templates and invalid App DB selection before admission", async () => {
    await db
      .insert(schema.projectTemplates)
      .values({ key: "retained-fixture" });
    await db.insert(schema.projectTemplateVersions).values({
      id: SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
      templateKey: "retained-fixture",
      version: "1",
      sourceRef: SOURCE_ONLY_ACCEPTANCE_REF,
      databaseEnabled: false,
    });
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: SOURCE_ONLY_ACCEPTANCE_VERSION_ID })
      .where(eq(schema.projectTemplates.key, "retained-fixture"));
    expect((await service.creationCatalog(actor)).templates).toHaveLength(4);
    for (const input of [
      { name: "Retired", template: "starter" },
      { name: "Retained only", template: "retained-fixture" },
      { name: "Invalid App", template: "app", database_enabled: false },
    ]) {
      await expect(service.create(actor, input)).rejects.toMatchObject({
        code: "request.validation_failed",
      });
    }
    expect(await db.select().from(schema.projects)).toHaveLength(0);
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: true })
      .where(eq(schema.projectTemplates.key, "retained-fixture"));
    // Publication is necessary, but an unknown future starter is not implicitly included.
    await expect(
      service.create(actor, {
        name: "Explicitly eligible fixture",
        template: "retained-fixture",
      }),
    ).rejects.toMatchObject({ code: "project.entitlement_unknown" });
    expect(await db.select().from(schema.projects)).toHaveLength(0);
    // Durable eligibility hides Basic even though its exact executable artifact is retained.
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: false })
      .where(eq(schema.projectTemplates.key, "basic"));
    expect(
      (await service.creationCatalog(actor)).templates.map(
        (entry) => entry.key,
      ),
    ).toEqual(["app", "website", "game"]);
    await expect(
      service.create(actor, { name: "Disabled Basic", template: "basic" }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: true })
      .where(eq(schema.projectTemplates.key, "basic"));
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: null })
      .where(eq(schema.projectTemplates.key, "retained-fixture"));
    await expect(
      service.create(actor, {
        name: "Inactive fixture",
        template: "retained-fixture",
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
  });

  it("copies atomic initial selection and Accounts policy, converges concurrent delivery and preserves later capability state", async () => {
    for (const template of ["app", "basic", "website", "game"]) {
      for (const selection of template === "app"
        ? [undefined, true]
        : [undefined, false, true]) {
        const input = {
          name: `${template} ${String(selection)}`,
          template,
          database_enabled: selection,
          idempotency_key: newUuidV7(),
        };
        const [created, replay] = await Promise.all([
          service.create(actor, input),
          service.create(actor, input),
        ]);
        expect(replay.id).toBe(created.id);
        expect(created.database_enabled).toBe(selection ?? template === "app");
        const row = await db.query.projects.findFirst({
          where: eq(schema.projects.id, parseProjectId(created.id)),
        });
        expect(row?.accountsEnabled).toBe(template === "app");
        expect(row?.databaseEnabledAt === null).toBe(!created.database_enabled);
        await expect(
          service.create(actor, {
            ...input,
            database_enabled: !created.database_enabled,
          }),
        ).rejects.toMatchObject({ code: "request.idempotency_conflict" });
      }
    }
    const input = {
      name: "Lost response",
      template: "basic",
      database_enabled: false,
    };
    const [first, duplicate] = await Promise.all([
      service.create(actor, input),
      service.create(actor, input),
    ]);
    expect(duplicate.id).toBe(first.id);
    await service.enableDatabase(actor, first.id);
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: false })
      .where(eq(schema.projectTemplates.key, "basic"));
    expect(await service.create(actor, input)).toMatchObject({
      id: first.id,
      database_enabled: true,
    });
    await db
      .update(schema.projectTemplates)
      .set({ createEnabled: true })
      .where(eq(schema.projectTemplates.key, "basic"));
    await expect(
      db
        .update(schema.projectTemplateVersions)
        .set({ databaseRequired: false })
        .where(eq(schema.projectTemplateVersions.templateKey, "app")),
    ).rejects.toMatchObject({
      cause: { message: "Template versions are immutable" },
    });
    await expect(
      db.insert(schema.projectTemplateVersions).values({
        id: newUuidV7(),
        templateKey: "app",
        version: "bad-policy",
        sourceRef: "invalid",
        databaseEnabled: false,
        databaseRequired: true,
      }),
    ).rejects.toThrow();
  });

  it("serves the real catalog through cookie-only control-panel access without provider/runtime effects", async () => {
    const app = createControlPanelProjectCreation();
    app.onError(
      (error) =>
        new Response(null, {
          status: error instanceof VibeEasyError ? error.status : 500,
        }),
    );
    const authFetch = vi.fn(async () =>
      Response.json({ user: { id: actor.userId } }),
    );
    const sandbox = vi.fn(() => {
      throw new Error("unexpected runtime access");
    });
    const env = {
      HYPERDRIVE: { connectionString: fixture.databaseUrl },
      BETTER_AUTH_URL: "https://auth.example",
      AUTH: { fetch: authFetch },
      PROJECT_COORDINATOR: { get: sandbox },
    } as unknown as Env;
    for (const headers of [
      {},
      { Authorization: "Bearer forged" },
      { Cookie: "valid", Authorization: "Bearer forged" },
    ]) {
      expect(
        (await app.request("/project-creation", { headers }, env)).status,
      ).toBe(401);
    }
    expect(authFetch).not.toHaveBeenCalled();
    const response = await app.request(
      "/project-creation",
      { headers: { Cookie: "valid" } },
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(ProjectCreationCatalogSchema.parse(await response.json())).toEqual(
      await service.creationCatalog(actor),
    );
    expect(authFetch).toHaveBeenCalledOnce();
    expect(sandbox).not.toHaveBeenCalled();
    authFetch.mockResolvedValueOnce(Response.json(null));
    expect(
      (
        await app.request(
          "/project-creation",
          { headers: { Cookie: "expired" } },
          env,
        )
      ).status,
    ).toBe(401);
  });
});
