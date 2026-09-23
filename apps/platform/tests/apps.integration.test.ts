import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7, parseId } from "@vibeeasy/protocol";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import { AppsService } from "../src/apps/service.js";
import type { Env } from "../src/env.js";
import type { VibeEasyError } from "../src/errors.js";
import { HeadlessIdeService } from "../src/ide/service.js";
import { CloudflareWorkspaceRuntime } from "../src/sandbox/ide-runtime.js";
import type { SandboxInstance } from "../src/sandbox/runtime.js";
import type { WorkspaceManager } from "../src/sandbox/workspace.js";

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
    expect(
      await service.list({ userId: actorId }, command.workspace_id),
    ).toContainEqual(first);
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
      env,
      new CloudflareWorkspaceRuntime(env, sandboxForApp, workspace),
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
});
