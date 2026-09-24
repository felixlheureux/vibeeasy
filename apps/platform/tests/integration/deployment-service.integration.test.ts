import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7 } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";
import { AppsService } from "../../src/apps/service.js";
import { DeploymentService } from "../../src/deployments/service.js";

describe("deployment service with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const workspaceId = newUuidV7();
  const appId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const appPublicId = `app_${encodeId(appId)}`;
  const apps = new AppsService(db, { ensureRepository: vi.fn() });
  const verifySource = vi.fn(async () => {});
  const build = vi.fn(async () => ({ artifact: "built" }));
  const stage = vi.fn(async () => ({
    workerName: "worker",
    url: "https://app.example.test",
  }));
  const verify = vi.fn(async () => {});
  const activate = vi.fn(async () => {});
  const service = new DeploymentService(
    db,
    apps,
    { verify: verifySource },
    { build },
    { stage, verify, activate },
  );

  afterAll(async () => {
    await db
      .update(schema.apps)
      .set({ activeDeploymentId: null })
      .where(eq(schema.apps.id, appId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.delete(schema.user).where(eq(schema.user.id, actorId));
    await db.$client.end();
  });

  it("pins a durable SHA, keeps failed releases inactive, and activates only after verification", async () => {
    await db.insert(schema.user).values({
      id: actorId,
      name: "Deployer",
      email: `${actorId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Deploy test",
      slug: `test-${workspaceId}`,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actorId, role: "owner" });
    await db
      .insert(schema.apps)
      .values({ id: appId, workspaceId, name: "App", slug: "app" });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      appId,
      fullName: `vibeeasy/app-${appId}`,
      providerRepositoryNumber: 123,
    });
    const actor = { userId: actorId };
    const firstRevision = { app_id: appPublicId, source_sha: "a".repeat(40) };
    verifySource.mockRejectedValueOnce(new Error("source SHA unavailable"));
    await expect(service.create(actor, firstRevision, "first")).rejects.toThrow(
      "source SHA unavailable",
    );
    expect(
      await db
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.appId, appId)),
    ).toHaveLength(0);
    const first = await service.create(actor, firstRevision, "first");
    expect(verifySource).toHaveBeenCalledWith(
      { fullName: `vibeeasy/app-${appId}`, providerRepositoryNumber: 123 },
      firstRevision.source_sha,
    );
    const sourceChecks = verifySource.mock.calls.length;
    expect(await service.create(actor, firstRevision, "first")).toBe(first);
    expect(verifySource).toHaveBeenCalledTimes(sourceChecks);
    await expect(
      service.create(
        actor,
        { ...firstRevision, source_sha: "b".repeat(40) },
        "first",
      ),
    ).rejects.toMatchObject({ code: "request.idempotency_conflict" });
    await expect(
      service.create({ userId: "stranger" }, firstRevision, "stranger"),
    ).rejects.toMatchObject({ code: "workspace.not_found" });

    await service.execute(first);
    expect(build).toHaveBeenCalledWith({
      revision: firstRevision,
      repository: {
        fullName: `vibeeasy/app-${appId}`,
        providerRepositoryNumber: 123,
      },
    });
    expect(stage).toHaveBeenCalledWith(appId, { artifact: "built" });
    expect(verify).toHaveBeenCalledWith("https://app.example.test");
    expect(activate).toHaveBeenCalledWith(appId, "worker");
    const [active] = await db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId));
    const firstInternalId = (
      await db
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.appId, appId))
    )[0]?.id;
    expect(active?.activeDeploymentId).toBe(firstInternalId);

    verify.mockRejectedValueOnce(new Error("health failed"));
    const second = await service.create(
      actor,
      { app_id: appPublicId, source_sha: "b".repeat(40) },
      "second",
    );
    await expect(service.execute(second)).rejects.toThrow("health failed");
    expect(activate).toHaveBeenCalledTimes(1);
    const [stillActive] = await db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId));
    expect(stillActive?.activeDeploymentId).toBe(firstInternalId);
    const rows = await db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.appId, appId));
    expect(rows.find((row) => row.sourceSha === "b".repeat(40))?.status).toBe(
      "failed",
    );

    activate.mockRejectedValueOnce(new Error("activation outcome unknown"));
    const third = await service.create(
      actor,
      { app_id: appPublicId, source_sha: "c".repeat(40) },
      "third",
    );
    await expect(service.execute(third)).rejects.toThrow(
      "activation outcome unknown",
    );
    const afterUnknown = await db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.appId, appId));
    expect(
      afterUnknown.find((row) => row.sourceSha === "c".repeat(40))?.status,
    ).toBe("deploying");
    const [activeAfterUnknown] = await db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.id, appId));
    expect(activeAfterUnknown?.activeDeploymentId).toBe(firstInternalId);
  });
});
