import { formatProjectId, newUuidV7, parseId } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import type { Env } from "../../src/env.js";
import type { VibeEasyError } from "../../src/errors.js";
import { AdmittedIdeOperations } from "../../src/ide/admitted-operations.js";
import { createWorkspaceAdmission } from "../../src/ide/workspace-admission-client.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  BASIC_VERSION_ID,
  GAME_VERSION_ID,
  WEBSITE_VERSION_ID,
} from "../../src/projects/templates/registry.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { ProjectSandboxStub } from "../../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

describe("projects service with PostgreSQL", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const projectName = `Test ${newUuidV7().slice(-8)}`;
  // This suite retains many lifecycle/recovery fixtures in one Workspace.
  // Capacity boundaries are exercised separately in project-admission.integration.test.ts.
  const service = new ProjectsService(db, {
    maxProjectsPerWorkspace: 100,
  });

  beforeAll(async () => {
    await db.insert(schema.user).values({
      id: actorId,
      name: "Integration actor",
      email: `${actorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Integration workspace",
      slug: `test-${workspaceId}`,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId,
      userId: actorId,
      role: "owner",
    });
  });

  afterAll(async () => {
    try {
      const failures: unknown[] = [];
      for (const remove of [
        () =>
          db
            .delete(schema.workspaces)
            .where(eq(schema.workspaces.id, workspaceId)),
        () => db.delete(schema.user).where(eq(schema.user.id, actorId)),
      ]) {
        try {
          await remove();
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length > 0)
        throw new AggregateError(failures, "Project fixture cleanup failed");
    } finally {
      await dbHandle.close();
    }
  });

  it("creates one project without a repository, replays the same key, and enforces membership", async () => {
    const command = {
      name: projectName,
      idempotency_key: newUuidV7(),
    };
    const first = await service.create({ userId: actorId }, command);
    const replay = await service.create({ userId: actorId }, command);
    expect(replay).toEqual(first);
    expect(first.id).toMatch(/^prj_[0-9a-z]{26}$/);
    expect(await service.get({ userId: actorId }, first.id)).toEqual(first);
    expect((await service.list({ userId: actorId })).projects).toContainEqual(
      first,
    );
    const sandboxForProject = vi.fn(
      () => ({}) as unknown as ProjectSandboxStub,
    );
    const workspace = {
      ensure: vi.fn(async () => ({
        status: "ready" as const,
        branch: "vibeeasy/dev",
        head_sha: "a".repeat(40),
        dev_process_id: "process-1",
        dev_process_pid: 1,
        dev_process_port: 5173,
      })),
      inspect: vi.fn(),
      checkpoint: vi.fn(),
      hydrate: vi.fn(),
    } as unknown as WorkspaceManager;
    const env = {
      VIBEEASY_APP_AUTH_ROOT_SECRET: "0123456789abcdef0123456789abcdef",
      PROJECT_SANDBOX: {
        idFromName: (name: string) => name,
        getByName: () => ({
          claimWorkspaceMutation: async () => ({
            status: "admitted",
            owner: {
              token: crypto.randomUUID(),
              epoch: 1,
              operationId: crypto.randomUUID(),
            },
          }),
          releaseWorkspaceMutation: async () => true,
          currentSourceGeneration: async () => 0,
        }),
      },
    } as unknown as Env;
    const ide = new AdmittedIdeOperations(
      db,
      service,
      new CloudflareWorkspaceRuntime(env, sandboxForProject, workspace),
      createWorkspaceAdmission(env.PROJECT_SANDBOX),
    );
    expect(
      (await ide.ensure({ userId: actorId }, first.id)).workspace.status,
    ).toBe("ready");
    expect(sandboxForProject).toHaveBeenCalledTimes(1);
    expect(workspace.ensure).toHaveBeenCalledWith(
      expect.anything(),
      {
        branch: "vibeeasy/dev",
        databaseEnabled: true,
        accountsEnabled: true,
        template: {
          versionId: APP_VERSION_ID,
          sourceRef: APP_SOURCE_REF,
          bootstrapAllowed: true,
          continuityBootstrapAllowed: true,
        },
      },
      expect.anything(),
    );
    await expect(
      ide.ensure({ userId: "another-user" }, first.id),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    expect(sandboxForProject).toHaveBeenCalledTimes(1);
    const keys = await db
      .select()
      .from(schema.idempotencyKeys)
      .where(
        and(
          eq(schema.idempotencyKeys.workspaceId, workspaceId),
          eq(schema.idempotencyKeys.actorId, actorId),
          eq(schema.idempotencyKeys.key, command.idempotency_key),
        ),
      );
    expect(keys).toHaveLength(1);

    await expect(
      service.create(
        { userId: actorId },
        { ...command, name: `${projectName} changed` },
      ),
    ).rejects.toMatchObject({
      code: "request.idempotency_conflict",
    } satisfies Partial<VibeEasyError>);
    await expect(
      service.get({ userId: "another-user" }, first.id),
    ).rejects.toMatchObject({
      code: "workspace.not_found",
    } satisfies Partial<VibeEasyError>);

    const recovery = {
      ...command,
      name: `${projectName} recovery`,
      idempotency_key: newUuidV7(),
    };
    const resumed = await service.create({ userId: actorId }, recovery);
    expect(resumed.name).toBe(recovery.name);
    const recoveredProjects = await db
      .select()
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.workspaceId, workspaceId),
          eq(schema.projects.name, recovery.name),
        ),
      );
    expect(recoveredProjects).toHaveLength(1);
  });

  it("reclaims expired idempotency keys and creates a new project", async () => {
    const expiredKey = newUuidV7();
    const oldProjectId = newUuidV7();
    const oldKeyRecordId = newUuidV7();

    // 1. Insert an expired idempotency record (expiresAt in the past)
    await db.insert(schema.idempotencyKeys).values({
      id: oldKeyRecordId,
      workspaceId,
      actorId,
      operation: "projects.create",
      key: expiredKey,
      requestHash: "stale-request-hash",
      responseJson: { projectId: oldProjectId },
      expiresAt: new Date(Date.now() - 10_000),
    });

    const command = {
      name: `Expired Project ${newUuidV7().slice(-8)}`,
      idempotency_key: expiredKey,
    };

    // 2. Call service.create with the expired idempotency key
    const created = await service.create({ userId: actorId }, command);
    expect(created.id).toMatch(/^prj_[0-9a-z]{26}$/);
    expect(parseId("project", created.id)).not.toBe(oldProjectId);

    // 3. Verify the previous record was replaced with an active unexpired record for the new project
    const [currentKey] = await db
      .select()
      .from(schema.idempotencyKeys)
      .where(
        and(
          eq(schema.idempotencyKeys.workspaceId, workspaceId),
          eq(schema.idempotencyKeys.actorId, actorId),
          eq(schema.idempotencyKeys.key, expiredKey),
        ),
      );
    expect(currentKey).toBeDefined();
    expect(currentKey?.id).not.toBe(oldKeyRecordId);
    expect(currentKey?.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect((currentKey?.responseJson as { projectId: string })?.projectId).toBe(
      parseId("project", created.id),
    );
  });

  it("honors explicit App, Basic, Website, Game selectors without aliasing", async () => {
    for (const [template, versionId] of [
      ["app", APP_VERSION_ID],
      ["basic", BASIC_VERSION_ID],
      ["website", WEBSITE_VERSION_ID],
      ["game", GAME_VERSION_ID],
    ] as const) {
      const input = { name: `Selector ${template} ${newUuidV7()}`, template };
      const created = await service.create({ userId: actorId }, input);
      expect(await service.create({ userId: actorId }, input)).toEqual(created);
      const selected = await db.query.projects.findFirst({
        where: eq(schema.projects.id, parseId("project", created.id)),
      });
      expect(selected?.templateVersionId).toBe(versionId);
      expect(selected?.databaseEnabled).toBe(template === "app");
      expect(created.database_enabled).toBe(template === "app");
      expect(selected?.accountsEnabled).toBe(template === "app");
      expect(created).not.toHaveProperty("template_version_id");
      expect(created).not.toHaveProperty("source_ref");
      await expect(
        service.create(
          { userId: actorId },
          { ...input, template: template === "app" ? "basic" : "app" },
        ),
      ).rejects.toMatchObject({ code: "project.slug_conflict" });
    }
  });

  describe("PostgreSQL creation recovery", () => {
    it("converges concurrent creation requests using the same idempotency key", async () => {
      const concurrentKey = newUuidV7();
      const command = {
        name: `Concurrent Project ${newUuidV7().slice(-8)}`,
        idempotency_key: concurrentKey,
      };

      // Run two simultaneous create calls with identical key and payload
      const [firstResult, secondResult] = await Promise.all([
        service.create({ userId: actorId }, command),
        service.create({ userId: actorId }, command),
      ]);

      expect(firstResult.id).toBe(secondResult.id);
      expect(firstResult.name).toBe(command.name);

      // The durable idempotency claim converges with the Project identity.

      const keys = await db
        .select()
        .from(schema.idempotencyKeys)
        .where(
          and(
            eq(schema.idempotencyKeys.workspaceId, workspaceId),
            eq(schema.idempotencyKeys.actorId, actorId),
            eq(schema.idempotencyKeys.key, concurrentKey),
          ),
        );
      expect(keys).toHaveLength(1);
      expect(keys[0].responseJson).toEqual({
        projectId: parseId("project", firstResult.id),
      });
    });

    it("creates a project naturally with only name (no workspace_id, no idempotency_key)", async () => {
      const naturalName = `Natural Project ${newUuidV7().slice(-8)}`;
      const project = await service.create(
        { userId: actorId },
        { name: naturalName },
      );
      expect(project.id).toMatch(/^prj_[0-9a-z]{26}$/);
      expect(project.name).toBe(naturalName);
      expect(project.last_activity_at).toBeDefined();

      // Verify no row was inserted into idempotency_keys
      const keys = await db
        .select()
        .from(schema.idempotencyKeys)
        .where(
          and(
            eq(schema.idempotencyKeys.workspaceId, workspaceId),
            eq(schema.idempotencyKeys.actorId, actorId),
            eq(schema.idempotencyKeys.key, project.id),
          ),
        );
      expect(keys).toHaveLength(0);
    });

    it("converges concurrent creation with the same name without idempotency keys", async () => {
      const concurrentName = `Concurrent Natural ${newUuidV7().slice(-8)}`;

      const [res1, res2] = await Promise.all([
        service.create({ userId: actorId }, { name: concurrentName }),
        service.create({ userId: actorId }, { name: concurrentName }),
      ]);

      expect(res1.id).toBe(res2.id);
      expect(res1.name).toBe(concurrentName);

      // Verify exactly ONE project row in DB
      const projectInternalId = parseId("project", res1.id);
      const projectRows = await db
        .select()
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.workspaceId, workspaceId),
            eq(schema.projects.id, projectInternalId),
          ),
        );
      expect(projectRows).toHaveLength(1);
      expect(projectRows[0].templateVersionId).toBe(APP_VERSION_ID);
    });

    it("recovers identical project on repeat/lost-response intent without creating a duplicate Project", async () => {
      const repeatName = `Lost Response Project ${newUuidV7().slice(-8)}`;
      const first = await service.create(
        { userId: actorId },
        { name: repeatName },
      );

      // Simulate caller losing response and retrying with the same natural intent
      const retry = await service.create(
        { userId: actorId },
        { name: repeatName },
      );

      expect(retry.id).toBe(first.id);
      expect(retry.name).toBe(first.name);
      expect(retry.slug).toBe(first.slug);

      const projectInternalId = parseId("project", first.id);
      const projectRows = await db
        .select()
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.workspaceId, workspaceId),
            eq(schema.projects.id, projectInternalId),
          ),
        );
      expect(projectRows).toHaveLength(1);
      expect(projectRows[0].templateVersionId).toBe(APP_VERSION_ID);
    });

    it("recovers a retained PostgreSQL intent without repository provisioning", async () => {
      const orphanName = `Retained Intent Project ${newUuidV7().slice(-8)}`;
      const orphanProjectId = newUuidV7();
      const slug = orphanName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      // A committed PostgreSQL intent survives a lost response.
      await db.insert(schema.projects).values({
        databaseEnabled: true,
        id: orphanProjectId,
        templateVersionId: APP_VERSION_ID,
        workspaceId,
        name: orphanName,
        slug,
      });

      const recovered = await service.create(
        { userId: actorId },
        { name: orphanName },
      );
      expect(parseId("project", recovered.id)).toBe(orphanProjectId);
    });

    it("recovers an existing identical creation intent", async () => {
      const existingName = `Existing Project ${newUuidV7().slice(-8)}`;
      const existingProjectId = newUuidV7();
      const slug = existingName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      await db.insert(schema.projects).values({
        databaseEnabled: true,
        id: existingProjectId,
        workspaceId,
        name: existingName,
        slug,
      });

      expect(
        (await service.create({ userId: actorId }, { name: existingName })).id,
      ).toBe(formatProjectId(existingProjectId));
    });
  });
});
