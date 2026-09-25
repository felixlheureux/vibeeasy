import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7, parseId } from "@vibeeasy/protocol";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import { AppsService } from "../../src/apps/service.js";
import type { Env } from "../../src/env.js";
import { normalizeError, VibeEasyError } from "../../src/errors.js";
import { createWorkspaceCoordinator } from "../../src/ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../../src/ide/preview-token.js";
import { HeadlessIdeService } from "../../src/ide/service.js";
import { CloudflareWorkspaceRuntime } from "../../src/sandbox/ide-runtime.js";
import type { SandboxInstance } from "../../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../../src/sandbox/workspace.js";

describe("apps service with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const workspaceId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const appName = `Test ${newUuidV7().slice(-8)}`;
  const github = {
    ensureRepository: vi.fn(async (appId: string) => ({
      id: Number.parseInt(appId.replaceAll("-", "").slice(-10), 16),
      fullName: `vibeeasy/app-${appId}`,
      mainSha: "a".repeat(40),
      developmentSha: "a".repeat(40),
    })),
  };
  const service = new AppsService(db, github);

  afterAll(async () => {
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
    await db.$client.end();
  });

  it("creates one app and repository, replays the same key, and enforces membership", async () => {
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
      name: appName,
      idempotency_key: newUuidV7(),
    };
    const first = await service.create({ userId: actorId }, command);
    const replay = await service.create({ userId: actorId }, command);
    expect(replay).toEqual(first);
    expect(first.id).toMatch(/^app_[0-9a-z]{26}$/);
    expect(await service.get({ userId: actorId }, first.id)).toEqual(first);
    expect((await service.list({ userId: actorId })).apps).toContainEqual(
      first,
    );
    const [repository] = await db
      .select()
      .from(schema.repositories)
      .where(eq(schema.repositories.appId, parseId("app", first.id)));
    expect(repository?.fullName).toBe(
      `vibeeasy/app-${parseId("app", first.id)}`,
    );
    const sandboxForApp = vi.fn(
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
      APP_COORDINATOR: {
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
      new CloudflareWorkspaceRuntime(env, sandboxForApp, workspace),
      createWorkspaceCoordinator(env.APP_COORDINATOR),
      createPreviewUrlIssuer({
        sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
        sandboxHostname: env.SANDBOX_HOSTNAME,
      }),
    );
    expect(
      (await ide.ensure({ userId: actorId }, first.id)).workspace.status,
    ).toBe("ready");
    expect(sandboxForApp).toHaveBeenCalledTimes(1);
    expect(workspace.ensure).toHaveBeenCalledWith(
      expect.anything(),
      {
        repository_full_name: `vibeeasy/app-${parseId("app", first.id)}`,
        branch: "vibeeasy/dev",
        repository_id: repository?.providerRepositoryNumber,
      },
      expect.anything(),
    );
    await expect(
      ide.ensure({ userId: "another-user" }, first.id),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    expect(sandboxForApp).toHaveBeenCalledTimes(1);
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
        { ...command, name: `${appName} changed` },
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
      name: `${appName} recovery`,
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
    const recoveredApps = await db
      .select()
      .from(schema.apps)
      .where(
        and(
          eq(schema.apps.workspaceId, workspaceId),
          eq(schema.apps.name, recovery.name),
        ),
      );
    expect(recoveredApps).toHaveLength(1);
  });

  it("reclaims expired idempotency keys and creates a new app", async () => {
    const expiredKey = newUuidV7();
    const oldAppId = newUuidV7();
    const oldKeyRecordId = newUuidV7();

    // 1. Insert an expired idempotency record (expiresAt in the past)
    await db.insert(schema.idempotencyKeys).values({
      id: oldKeyRecordId,
      workspaceId,
      actorId,
      operation: "apps.create",
      key: expiredKey,
      requestHash: "stale-request-hash",
      responseJson: { appId: oldAppId },
      expiresAt: new Date(Date.now() - 10_000),
    });

    const command = {
      workspace_id: `wsp_${encodeId(workspaceId)}`,
      name: `Expired App ${newUuidV7().slice(-8)}`,
      idempotency_key: expiredKey,
    };

    // 2. Call service.create with the expired idempotency key
    const created = await service.create({ userId: actorId }, command);
    expect(created.id).toMatch(/^app_[0-9a-z]{26}$/);
    expect(parseId("app", created.id)).not.toBe(oldAppId);

    // 3. Verify the previous record was replaced with an active unexpired record for the new app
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
    expect((currentKey?.responseJson as { appId: string })?.appId).toBe(
      parseId("app", created.id),
    );
  });

  describe("apps provisioning fault matrix", () => {
    function createTestIde() {
      const sandboxForApp = vi.fn(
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
        APP_COORDINATOR: {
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
          new CloudflareWorkspaceRuntime(env, sandboxForApp, workspace),
          createWorkspaceCoordinator(env.APP_COORDINATOR),
          createPreviewUrlIssuer({
            sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET,
            sandboxHostname: env.SANDBOX_HOSTNAME,
          }),
        ),
        workspace,
        sandboxForApp,
      };
    }

    it("rejects workspace usage when app source is in partial provisioning state and cleanly recovers on retry", async () => {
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

      // 2. The app row and idempotency key were registered, but repository was NOT linked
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
      const pendingAppId = (pendingKey?.responseJson as { appId: string })
        ?.appId;
      const pendingPublicId = `app_${encodeId(pendingAppId)}`;

      const [orphanRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, pendingAppId));
      expect(orphanRepo).toBeUndefined();

      // 3. Any attempt to use workspace before source is ready fails with app.provisioning
      await expect(
        ide.ensure({ userId: actorId }, pendingPublicId),
      ).rejects.toMatchObject({
        code: "app.provisioning",
      });

      // 4. Retry with the SAME idempotency key cleanly recovers and completes provisioning
      const recovered = await service.create({ userId: actorId }, faultCommand);
      expect(recovered.id).toBe(pendingPublicId);

      const [linkedRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, pendingAppId));
      expect(linkedRepo).toBeDefined();
      expect(linkedRepo?.fullName).toBe(`vibeeasy/app-${pendingAppId}`);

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
        name: `Rate Limited App ${newUuidV7().slice(-8)}`,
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
      const app = await service.create({ userId: actorId }, command);
      expect(app.name).toBe(command.name);
    });

    it("converges concurrent creation requests using the same idempotency key", async () => {
      const concurrentKey = newUuidV7();
      const command = {
        workspace_id: `wsp_${encodeId(workspaceId)}`,
        name: `Concurrent App ${newUuidV7().slice(-8)}`,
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
      const appId = parseId("app", firstResult.id);
      const repos = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, appId));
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

    it("creates an app naturally with only name (no workspace_id, no idempotency_key)", async () => {
      const naturalName = `Natural App ${newUuidV7().slice(-8)}`;
      const app = await service.create(
        { userId: actorId },
        { name: naturalName },
      );
      expect(app.id).toMatch(/^app_[0-9a-z]{26}$/);
      expect(app.name).toBe(naturalName);
      expect(app.last_activity_at).toBeDefined();

      // Verify no row was inserted into idempotency_keys
      const keys = await db
        .select()
        .from(schema.idempotencyKeys)
        .where(
          and(
            eq(schema.idempotencyKeys.workspaceId, workspaceId),
            eq(schema.idempotencyKeys.actorId, actorId),
            eq(schema.idempotencyKeys.key, app.id),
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

      // Verify exactly ONE app row in DB
      const appInternalId = parseId("app", res1.id);
      const appRows = await db
        .select()
        .from(schema.apps)
        .where(
          and(
            eq(schema.apps.workspaceId, workspaceId),
            eq(schema.apps.id, appInternalId),
          ),
        );
      expect(appRows).toHaveLength(1);

      // Verify exactly ONE repository row in DB
      const repoRows = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, appInternalId));
      expect(repoRows).toHaveLength(1);
    });

    it("recovers identical app on repeat/lost-response intent without creating duplicate app or repo", async () => {
      const repeatName = `Lost Response App ${newUuidV7().slice(-8)}`;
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

      const appInternalId = parseId("app", first.id);
      const appRows = await db
        .select()
        .from(schema.apps)
        .where(
          and(
            eq(schema.apps.workspaceId, workspaceId),
            eq(schema.apps.id, appInternalId),
          ),
        );
      expect(appRows).toHaveLength(1);

      const repoRows = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, appInternalId));
      expect(repoRows).toHaveLength(1);
    });

    it("recovers when local repository persistence initially failed", async () => {
      const orphanName = `Orphan Repo App ${newUuidV7().slice(-8)}`;
      const orphanAppId = newUuidV7();
      const slug = orphanName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      // App row exists, GitHub repo exists, but repositories table row is missing (local failure)
      await db.insert(schema.apps).values({
        id: orphanAppId,
        workspaceId,
        name: orphanName,
        slug,
      });

      const recovered = await service.create(
        { userId: actorId },
        { name: orphanName },
      );
      expect(parseId("app", recovered.id)).toBe(orphanAppId);

      const [linkedRepo] = await db
        .select()
        .from(schema.repositories)
        .where(eq(schema.repositories.appId, orphanAppId));
      expect(linkedRepo).toBeDefined();
      expect(linkedRepo?.fullName).toBe(`vibeeasy/app-${orphanAppId}`);
    });

    it("rejects creation when an app with the same slug is archived", async () => {
      const archivedName = `Archived App ${newUuidV7().slice(-8)}`;
      const archivedAppId = newUuidV7();
      const slug = archivedName.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      await db.insert(schema.apps).values({
        id: archivedAppId,
        workspaceId,
        name: archivedName,
        slug,
        archivedAt: new Date(),
      });

      await expect(
        service.create({ userId: actorId }, { name: archivedName }),
      ).rejects.toMatchObject({
        code: "app.slug_conflict",
      } satisfies Partial<VibeEasyError>);
    });
  });
});
