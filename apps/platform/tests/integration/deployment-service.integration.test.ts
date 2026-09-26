import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it, vi } from "vitest";
import { DeploymentService } from "../../src/deployments/service.js";
import { ProjectsService } from "../../src/projects/service.js";

describe("deployment service with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const workspaceId = newUuidV7();
  const projectId = newUuidV7();
  const actorId = `test-${newUuidV7()}`;
  const projectPublicId = formatProjectId(projectId);
  const projects = new ProjectsService(db, { ensureRepository: vi.fn() });
  const verifySource = vi.fn(async () => {});
  const build = vi.fn(async () => ({ artifact: "built" }));
  const stage = vi.fn(async () => ({
    workerName: "worker",
    url: "https://project.example.test",
  }));
  const verify = vi.fn(async () => {});
  const activate = vi.fn(async () => {});
  const service = new DeploymentService(
    db,
    projects,
    { verify: verifySource },
    { build },
    { stage, verify, activate },
  );

  afterAll(async () => {
    await db
      .update(schema.projects)
      .set({ activeDeploymentId: null })
      .where(eq(schema.projects.id, projectId));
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
      .insert(schema.projects)
      .values({ id: projectId, workspaceId, name: "Project", slug: "project" });
    await db.insert(schema.repositories).values({
      id: newUuidV7(),
      projectId,
      fullName: `vibeeasy/project-${projectId}`,
      providerRepositoryNumber: 123,
    });
    const actor = { userId: actorId };
    const firstRevision = {
      project_id: projectPublicId,
      source_sha: "a".repeat(40),
    };
    verifySource.mockRejectedValueOnce(new Error("source SHA unavailable"));
    await expect(service.create(actor, firstRevision, "first")).rejects.toThrow(
      "source SHA unavailable",
    );
    expect(
      await db
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.projectId, projectId)),
    ).toHaveLength(0);
    const first = await service.create(actor, firstRevision, "first");
    expect(verifySource).toHaveBeenCalledWith(
      {
        fullName: `vibeeasy/project-${projectId}`,
        providerRepositoryNumber: 123,
      },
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
        fullName: `vibeeasy/project-${projectId}`,
        providerRepositoryNumber: 123,
      },
    });
    expect(stage).toHaveBeenCalledWith(projectId, { artifact: "built" });
    expect(verify).toHaveBeenCalledWith("https://project.example.test");
    expect(activate).toHaveBeenCalledWith(projectId, "worker");
    const [active] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const firstInternalId = (
      await db
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.projectId, projectId))
    )[0]?.id;
    expect(active?.activeDeploymentId).toBe(firstInternalId);

    verify.mockRejectedValueOnce(new Error("health failed"));
    const second = await service.create(
      actor,
      { project_id: projectPublicId, source_sha: "b".repeat(40) },
      "second",
    );
    await expect(service.execute(second)).rejects.toThrow("health failed");
    expect(activate).toHaveBeenCalledTimes(1);
    const [stillActive] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(stillActive?.activeDeploymentId).toBe(firstInternalId);
    const rows = await db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.projectId, projectId));
    expect(rows.find((row) => row.sourceSha === "b".repeat(40))?.status).toBe(
      "failed",
    );

    activate.mockRejectedValueOnce(new Error("activation outcome unknown"));
    const third = await service.create(
      actor,
      { project_id: projectPublicId, source_sha: "c".repeat(40) },
      "third",
    );
    await expect(service.execute(third)).rejects.toThrow(
      "activation outcome unknown",
    );
    const afterUnknown = await db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.projectId, projectId));
    expect(
      afterUnknown.find((row) => row.sourceSha === "c".repeat(40))?.status,
    ).toBe("deploying");
    const [activeAfterUnknown] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    expect(activeAfterUnknown?.activeDeploymentId).toBe(firstInternalId);
  });
});
