import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";

describe("deployment constraints with PostgreSQL", () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const workspaceId = newUuidV7();
  const projectA = newUuidV7();
  const projectB = newUuidV7();
  const deploymentA = newUuidV7();
  const deploymentB = newUuidV7();
  const workflowId = `test-${newUuidV7()}`;

  afterAll(async () => {
    await db
      .update(schema.projects)
      .set({ activeDeploymentId: null })
      .where(eq(schema.projects.workspaceId, workspaceId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await db.$client.end();
  });

  it("stores deployment history and enforces active project, workflow, and SHA constraints", async () => {
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Deployment constraint test",
      slug: `test-${workspaceId}`,
    });
    await db.insert(schema.projects).values([
      { id: projectA, workspaceId, name: "Project A", slug: "project-a" },
      { id: projectB, workspaceId, name: "Project B", slug: "project-b" },
    ]);
    await db.insert(schema.deployments).values([
      {
        id: deploymentA,
        projectId: projectA,
        sourceSha: "a".repeat(40),
        status: "succeeded",
        workflowInstanceId: workflowId,
      },
      {
        id: deploymentB,
        projectId: projectB,
        sourceSha: "b".repeat(40),
      },
    ]);
    await db
      .update(schema.projects)
      .set({ activeDeploymentId: deploymentA })
      .where(eq(schema.projects.id, projectA));
    const [active] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectA));
    expect(active?.activeDeploymentId).toBe(deploymentA);

    await expect(
      db
        .update(schema.projects)
        .set({ activeDeploymentId: deploymentB })
        .where(eq(schema.projects.id, projectA)),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: projectA,
        sourceSha: "c".repeat(40),
        workflowInstanceId: workflowId,
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: projectA,
        sourceSha: "A".repeat(40),
      }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: projectA,
        sourceSha: "short",
      }),
    ).rejects.toThrow();
    const rows = await db.select().from(schema.deployments);
    expect(
      rows.filter(
        (row) => row.projectId === projectA || row.projectId === projectB,
      ),
    ).toHaveLength(2);
  });
});
