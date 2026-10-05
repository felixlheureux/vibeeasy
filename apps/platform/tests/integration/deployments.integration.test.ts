import { newUuidV7 } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import { fixture } from "./support/production-migration-fixture.js";

it("requires one Project-owned checkpoint per deployment and same-Project active/desired pointers", async () => {
  const a = await fixture(inject("databaseUrl"));
  const b = await fixture(inject("databaseUrl"));
  try {
    await a.db
      .update(schema.projects)
      .set({ activeDeploymentId: a.deploymentId })
      .where(eq(schema.projects.id, a.projectId));
    for (const pointer of [
      "activeDeploymentId",
      "desiredDeploymentId",
    ] as const) {
      await expect(
        a.db
          .update(schema.projects)
          .set({ [pointer]: b.deploymentId })
          .where(eq(schema.projects.id, a.projectId)),
      ).rejects.toThrow();
    }
    await expect(
      a.db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: a.projectId,
        sourceCheckpointId: b.checkpointId,
      }),
    ).rejects.toThrow();
    await expect(
      a.db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: a.projectId,
        sourceCheckpointId: a.checkpointId,
      }),
    ).rejects.toThrow();
    await expect(
      a.db.$client.query(
        "INSERT INTO deployments(id, project_id) VALUES($1, $2)",
        [newUuidV7(), a.projectId],
      ),
    ).rejects.toThrow();
    await expect(
      a.db
        .insert(schema.deploymentSteps)
        .values({ deploymentId: a.deploymentId, key: "build", attempt: -1 }),
    ).rejects.toThrow();
    await expect(
      a.db.insert(schema.deploymentSteps).values({
        deploymentId: a.deploymentId,
        key: "build",
        retrySafe: true,
      }),
    ).rejects.toThrow();
  } finally {
    try {
      await a.cleanup();
    } finally {
      await b.cleanup();
    }
  }
});
