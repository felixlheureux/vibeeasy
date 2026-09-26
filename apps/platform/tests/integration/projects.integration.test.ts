import {
  encodeId,
  formatProjectId,
  newUuidV7,
  parseId,
} from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import type { Env } from "../../src/env.js";
import { normalizeError, VibeEasyError } from "../../src/errors.js";
import { createWorkspaceCoordinator } from "../../src/ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../../src/ide/preview-token.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { ProjectsService } from "../../src/projects/service.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { SandboxInstance } from "../../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

describe("projects service with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const projectName = `Test ${newUuidV7().slice(-8)}`;
  const github = {
    ensureRepository: vi.fn(async (projectId: string) => ({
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

  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
    await db.$client.end();
  });

  it("creates one project and repository, replays the same key, and enforces membership", async () => {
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

    const command = {
      workspace_id: `wsp_${encodeId(workspaceId)}`,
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
    const [repository] = await db
      .select()
      .from(schema.repositories)
      .where(eq(schema.repositories.projectId, parseId("project", first.id)));
    expect(repository?.fullName).toBe(
      `vibeeasy/project-${parseId("project", first.id)}`,
    );
    const sandboxForProject = vi.fn(
      () =>
        ({
          setKeepAlive: vi.fn(async () => {}),
        }) as unknown as SandboxInstance,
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
      SANDBOX_ACCESS_SECRET: "test-preview-secret",
      SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
      PROJECT_COORDINATOR: {
        idFromName: (name: string) => name,
        get: () => ({
          acquire: async () => ({
            status: "acquired",
            token: crypto.randomUUID(),
            expiresAt: Date.now() + 60_000,
          }),
          release: async () => true,
        }),
      },
    } as unknown as Env;
    const ide = new HeadlessIdeService(
      db,
      service,
      new CloudflareWorkspaceRuntime(env, sandboxForProject, workspace),
      createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
      createPreviewUrlIssuer({
        sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
        sandboxHostname: env.SANDBOX_HOSTNAME,
      }),
    );
    expect(
      (await ide.ensure({ userId: actorId }, first.id)).workspace.status,
    ).toBe("ready");
    expect(sandboxForProject).toHaveBeenCalledTimes(1);
    expect(workspace.ensure).toHaveBeenCalledWith(
      expect.anything(),
      {
        repository_full_name: `vibeeasy/project-${parseId("project", first.id)}`,
        branch: "vibeeasy/dev",
        repository_id: repository?.providerRepositoryNumber,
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
    github.ensureRepository.mockRejectedValueOnce(
      new Error("provider temporarily unavailable"),
    );
    await expect(service.create({ userId: actorId }, recovery)).rejects.toThrow(
      "provider temporarily unavailable",
    );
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
      workspace_id: `wsp_${encodeId(workspaceId)}`,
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

  describe("projects provisioning fault matrix", () => {
    function createTestIde() {
      const sandboxForProject = vi.fn(
        () =>
          ({
            setKeepAlive: vi.fn(async () => {}),
          }) as unknown as SandboxInstance,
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
        SANDBOX_ACCESS_SECRET: "test-preview-secret",
        SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
        PROJECT_COORDINATOR: {
          idFromName: (name: string) => name,
          get: () => ({
            acquire: async () => ({
              status: "acquired",
              token: crypto.randomUUID(),
              expiresAt: Date.now() + 60_000,
            }),
            release: async () => true,
          }),
        },
      } as unknown as Env;
      return {
        ide: new HeadlessIdeService(
          db,
          service,
          new CloudflareWorkspaceRuntime(env, sandboxForProject, workspace),
          createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
          createPreviewUrlIssuer({
            sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
            sandboxHostname: env.SANDBOX_HOSTNAME,
          }),
        ),
        workspace,
        sandboxForProject,
      };
    }

    it("rejects workspace usage when project source is in partial provisioning state and cleanly recovers on retry", async () => {
      const { ide } = createTestIde();
      const faultKey = newUuidV7();
      const faultCommand = {
        workspace_id: `wsp_${encodeId(workspaceId)}`,
        name: `Fault GitHub ${newUuidV7().slice(-8)}`,
        idempotency_key: faultKey,
      };

      // 1. Simulate GitHub provisioning failure (e.g. 500 downstream or network loss)
      github.ensureRepository.mockRejectedValueOnce(
        new Error("GitHub API 500 internal server error"),
      );

      await expect(
        service.create({ userId: actorId }, faultCommand),
      ).rejects.toThrow("GitHub API 500 internal server error");

      // 2. The project row and idempotency key were registered, but repository was NOT linked
      const [pendingKey] = await db
        .select()
        .from(schema.idempotencyKeys)
        .where(
          and(
            eq(schema.idempotencyKeys.workspaceId, workspaceId),
            eq(schema.idempotencyKeys.actorId, actorId),
            eq(schema.idempotencyKeys.key, faultKey),
          ),
        );
      expect(pendingKey).toBeDefined();
      expect(pendingKey?.statusCode).toBeNull();
      const pendingProjectId = (
        pendingKey?.responseJson as { projectId: string }
      )?.projectId;
      const pendingPublicId = formatProjectId(pendingProjectId);

      const [orphanRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, pendingProjectId));
      expect(orphanRepo).toBeUndefined();

      // 3. Any attempt to use workspace before source is ready fails with project.provisioning
      await expect(
        ide.ensure({ userId: actorId }, pendingPublicId),
      ).rejects.toMatchObject({
        code: "project.provisioning",
      });

      // 4. Retry with the SAME idempotency key cleanly recovers and completes provisioning
      const recovered = await service.create({ userId: actorId }, faultCommand);
      expect(recovered.id).toBe(pendingPublicId);

      const [linkedRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, pendingProjectId));
      expect(linkedRepo).toBeDefined();
      expect(linkedRepo?.fullName).toBe(`vibeeasy/project-${pendingProjectId}`);

      // 5. Subsequent workspace operations now succeed
      expect(
        (await ide.ensure({ userId: actorId }, pendingPublicId)).workspace
          .status,
      ).toBe("ready");
    });

    it("normalizes provider rate limits (429) and converges upon retry", async () => {
      const rateLimitKey = newUuidV7();
      const command = {
        workspace_id: `wsp_${encodeId(workspaceId)}`,
        name: `Rate Limited Project ${newUuidV7().slice(-8)}`,
        idempotency_key: rateLimitKey,
      };

      // 1. Simulate provider rate limit (HTTP 429)
      const rateLimitError = Object.assign(new Error("rate limit exceeded"), {
        status: 429,
      });
      github.ensureRepository.mockRejectedValueOnce(rateLimitError);

      let caughtError: unknown;
      try {
        await service.create({ userId: actorId }, command);
      } catch (err) {
        caughtError = err;
      }
      expect(caughtError).toBeDefined();

      // 2. Verify error classification maps to provider.rate_limited
      const normalized = normalizeError(caughtError);
      expect(normalized).toBeInstanceOf(VibeEasyError);
      expect(normalized.code).toBe("provider.rate_limited");
      expect(normalized.status).toBe(503);
      expect(normalized.definition.retry).toBe("backoff");

      // 3. Retry with same key succeeds once rate limit clears
      const project = await service.create({ userId: actorId }, command);
      expect(project.name).toBe(command.name);
    });

    it("converges concurrent creation requests using the same idempotency key", async () => {
      const concurrentKey = newUuidV7();
      const command = {
        workspace_id: `wsp_${encodeId(workspaceId)}`,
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

      // Verify exactly one repository record and one idempotency key exist
      const projectId = parseId("project", firstResult.id);
      const repos = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, projectId));
      expect(repos).toHaveLength(1);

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
      expect(keys[0].statusCode).toBe(201);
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

      // Verify exactly ONE repository row in DB
      const repoRows = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, projectInternalId));
      expect(repoRows).toHaveLength(1);
    });

    it("recovers identical project on repeat/lost-response intent without creating duplicate project or repo", async () => {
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

      const repoRows = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, projectInternalId));
      expect(repoRows).toHaveLength(1);
    });

    it("recovers when local repository persistence initially failed", async () => {
      const orphanName = `Orphan Repo Project ${newUuidV7().slice(-8)}`;
      const orphanProjectId = newUuidV7();
      const slug = orphanName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      // Project row exists, GitHub repo exists, but repositories table row is missing (local failure)
      await db.insert(schema.projects).values({
        id: orphanProjectId,
        workspaceId,
        name: orphanName,
        slug,
      });

      const recovered = await service.create(
        { userId: actorId },
        { name: orphanName },
      );
      expect(parseId("project", recovered.id)).toBe(orphanProjectId);

      const [linkedRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.projectId, orphanProjectId));
      expect(linkedRepo).toBeDefined();
      expect(linkedRepo?.fullName).toBe(`vibeeasy/project-${orphanProjectId}`);
    });

    it("rejects creation when a project with the same slug is archived", async () => {
      const archivedName = `Archived Project ${newUuidV7().slice(-8)}`;
      const archivedProjectId = newUuidV7();
      const slug = archivedName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      await db.insert(schema.projects).values({
        id: archivedProjectId,
        workspaceId,
        name: archivedName,
        slug,
        archivedAt: new Date(),
      });

      await expect(
        service.create({ userId: actorId }, { name: archivedName }),
      ).rejects.toMatchObject({
        code: "project.slug_conflict",
      } satisfies Partial<VibeEasyError>);
    });
  });
});
