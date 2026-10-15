import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { describe, expect, inject, it, vi } from "vitest";
import { declareCheckpointDeployment } from "../../src/deployments/intent.js";
import { createDeploymentPhases } from "../../src/deployments/phase-composition.js";
import {
  type DeploymentPhase,
  DeploymentPhaseFailure,
  DeploymentService,
  deploymentStepKeys,
} from "../../src/deployments/service.js";
import type { Env } from "../../src/env.js";
import { activationReceipt } from "./support/activation-receipt.js";
import { fixture } from "./support/production-migration-fixture.js";

async function setup(databaseRequired = true) {
  const f = await fixture(inject("databaseUrl"), { databaseRequired });
  await f.db
    .update(schema.developmentCheckpoints)
    .set({ reason: "manual" })
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  await f.db
    .update(schema.projects)
    .set({ desiredDeploymentId: f.deploymentId })
    .where(eq(schema.projects.id, f.projectId));
  const fakePhase = (): DeploymentPhase => ({
    execute: vi.fn(async () => {}),
    reconcile: vi.fn(async () => "unknown" as const),
  });
  const phases = {
    build: fakePhase(),
    database: fakePhase(),
    migrate: fakePhase(),
    publish: fakePhase(),
    health: fakePhase(),
    activate: {
      ...fakePhase(),
      execute: vi.fn(async (context) => activationReceipt(f.db, context)),
    },
  };
  const service = new DeploymentService(f.db, phases);
  const step = async (key: (typeof deploymentStepKeys)[number]) =>
    (
      await f.db
        .select()
        .from(schema.deploymentSteps)
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, f.deploymentId),
            eq(schema.deploymentSteps.key, key),
          ),
        )
    )[0];
  const deployment = async () =>
    (
      await f.db
        .select()
        .from(schema.deployments)
        .where(eq(schema.deployments.id, f.deploymentId))
    )[0];
  return { ...f, phases, service, step, deployment };
}

describe("durable deployment phases with PostgreSQL", () => {
  it("queued intent stays queued until admitted; fixed ordered phases converge and terminal replay preserves active truth", async () => {
    const f = await setup();
    try {
      expect((await f.deployment())?.status).toBe("queued");
      expect(await f.service.runPhase(f.deploymentId, "publish")).toBe(
        "failed",
      );
      expect(f.phases.publish?.execute).not.toHaveBeenCalled();
      for (const key of deploymentStepKeys) {
        expect(await f.service.runPhase(f.deploymentId, key)).toBe("succeeded");
        expect(await f.service.runPhase(f.deploymentId, key)).toBe("succeeded");
        expect(f.phases[key]?.execute).toHaveBeenCalledOnce();
        expect(await f.step(key)).toMatchObject({
          status: "succeeded",
          attempt: 1,
          retrySafe: false,
          startedAt: expect.any(Date),
          finishedAt: expect.any(Date),
        });
      }
      expect((await f.deployment())?.status).toBe("succeeded");
      await f.db
        .update(schema.deployments)
        .set({ cancelRequestedAt: new Date() })
        .where(eq(schema.deployments.id, f.deploymentId));
      expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
        "succeeded",
      );
      expect((await f.deployment())?.status).toBe("succeeded");
      expect(
        (
          await f.db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, f.projectId))
        )[0]?.activeDeploymentId,
      ).toBe(f.deploymentId);
    } finally {
      await f.cleanup();
    }
  });

  it.each(["superseded", "cancelled"] as const)(
    "%s before start skips all phases without provider work",
    async (reason) => {
      const f = await setup();
      try {
        if (reason === "superseded")
          await f.db
            .update(schema.projects)
            .set({ desiredDeploymentId: null })
            .where(eq(schema.projects.id, f.projectId));
        else
          await f.db
            .update(schema.deployments)
            .set({ cancelRequestedAt: new Date() })
            .where(eq(schema.deployments.id, f.deploymentId));
        expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
          "stopped",
        );
        expect((await f.deployment())?.status).toBe(
          reason === "superseded" ? "superseded" : "cancelled",
        );
        expect(
          (
            await f.db
              .select()
              .from(schema.deploymentSteps)
              .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId))
          ).every((step) => step.status === "skipped"),
        ).toBe(true);
        expect(f.phases.build?.execute).not.toHaveBeenCalled();
      } finally {
        await f.cleanup();
      }
    },
  );

  it.each(["database", "migrate", "publish", "health", "activate"] as const)(
    "desired truth changes before %s; no new phase or activation",
    async (next) => {
      const f = await setup();
      try {
        for (const key of deploymentStepKeys.slice(
          0,
          deploymentStepKeys.indexOf(next),
        ))
          await f.service.runPhase(f.deploymentId, key);
        await f.db
          .update(schema.projects)
          .set({ desiredDeploymentId: null })
          .where(eq(schema.projects.id, f.projectId));
        expect(await f.service.runPhase(f.deploymentId, next)).toBe("stopped");
        expect(f.phases[next]?.execute).not.toHaveBeenCalled();
        expect(
          (
            await f.db
              .select()
              .from(schema.projects)
              .where(eq(schema.projects.id, f.projectId))
          )[0]?.activeDeploymentId,
        ).toBeNull();
      } finally {
        await f.cleanup();
      }
    },
  );

  it("safe failed restart keeps prior success and exact deployment/checkpoint identity", async () => {
    const f = await setup();
    try {
      await f.service.runPhase(f.deploymentId, "build");
      vi.mocked(f.phases.database.execute).mockRejectedValueOnce(
        new DeploymentPhaseFailure("safe", new Error("settled_before_effect")),
      );
      expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
        "failed",
      );
      expect(await f.step("database")).toMatchObject({
        retrySafe: true,
        attempt: 1,
      });
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "succeeded",
      );
      expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
        "succeeded",
      );
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
      expect(await f.step("database")).toMatchObject({
        status: "succeeded",
        attempt: 2,
      });
      expect(f.phases.database?.execute).toHaveBeenLastCalledWith({
        projectId: f.projectId,
        deploymentId: f.deploymentId,
        checkpointId: f.checkpointId,
      });
    } finally {
      await f.cleanup();
    }
  });

  it("unknown provider outcome blocks replay and later phases until exact inspection succeeds", async () => {
    const f = await setup();
    try {
      vi.mocked(f.phases.build.execute).mockRejectedValueOnce(
        new Error("untrusted provider body"),
      );
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "reconciling",
      );
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "reconciling",
      );
      expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
        "reconciling",
      );
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
      expect(f.phases.database?.execute).not.toHaveBeenCalled();
      expect(await f.step("build")).toMatchObject({
        errorCode: "deployment.failed",
        attempt: 1,
      });
      vi.mocked(f.phases.build.reconcile).mockResolvedValue("succeeded");
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "succeeded",
      );
      expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
        "succeeded",
      );
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
    } finally {
      await f.cleanup();
    }
  });

  it("settled absence permits explicit retry; missing phase and nonretryable failure remain blocked", async () => {
    const f = await setup();
    try {
      vi.mocked(f.phases.build.execute).mockRejectedValueOnce(
        new Error("unknown"),
      );
      await f.service.runPhase(f.deploymentId, "build");
      vi.mocked(f.phases.build.reconcile).mockResolvedValue("retry_safe");
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe("failed");
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "succeeded",
      );
      const missing = new DeploymentService(f.db, { build: f.phases.build });
      expect(await missing.runPhase(f.deploymentId, "database")).toBe("failed");
      expect(await missing.admit(f.deploymentId)).toBe("ready");
      expect((await f.deployment())?.status).toBe("failed");
      expect(await missing.runPhase(f.deploymentId, "database")).toBe("failed");
      expect(await f.step("database")).toMatchObject({
        retrySafe: false,
        attempt: 1,
      });
    } finally {
      await f.cleanup();
    }
  });

  it("concurrent callbacks never execute the same unresolved effect twice", async () => {
    const f = await setup();
    const entered = Promise.withResolvers<void>(),
      release = Promise.withResolvers<void>();
    let first: Promise<unknown> | undefined;
    const independentHandle = await createConnectedDatabase(
      inject("databaseUrl"),
    );
    const independent = independentHandle.db;
    try {
      vi.mocked(f.phases.build.execute).mockImplementation(async () => {
        entered.resolve();
        await release.promise;
      });
      first = f.service.runPhase(f.deploymentId, "build").catch((error) => {
        entered.reject(error);
        throw error;
      });
      await entered.promise;
      expect(
        await new DeploymentService(independent, f.phases).runPhase(
          f.deploymentId,
          "build",
        ),
      ).toBe("reconciling");
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
      release.resolve();
      expect(await first).toBe("succeeded");
      expect(await f.step("build")).toMatchObject({
        status: "succeeded",
        attempt: 1,
      });
    } finally {
      release.resolve();
      try {
        await first;
      } finally {
        await independentHandle.close();
        await f.cleanup();
      }
    }
  });

  it("provider success plus real DB rejection retains reconciling state and never re-executes", async () => {
    const f = await setup();
    const suffix = newUuidV7().replaceAll("-", "");
    const fn = `reject_step_${suffix}`;
    const trigger = `reject_step_${suffix}`;
    try {
      await f.db.$client.query(
        `CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.deployment_id = '${f.deploymentId}' AND NEW.status = 'succeeded' THEN RAISE EXCEPTION 'controlled persistence loss'; END IF; RETURN NEW; END $$`,
      );
      await f.db.$client.query(
        `CREATE TRIGGER ${trigger} BEFORE UPDATE ON deployment_steps FOR EACH ROW EXECUTE FUNCTION ${fn}()`,
      );
      await expect(
        f.service.runPhase(f.deploymentId, "build"),
      ).rejects.toMatchObject({ code: "deployment.failed" });
      expect(await f.step("build")).toMatchObject({
        status: "reconciling",
        attempt: 1,
      });
      expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
        "reconciling",
      );
      await f.db.$client.query(`DROP TRIGGER ${trigger} ON deployment_steps`);
      vi.mocked(f.phases.build.reconcile).mockResolvedValue("succeeded");
      expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
        "succeeded",
      );
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
    } finally {
      await f.db.$client.query(
        `DROP TRIGGER IF EXISTS ${trigger} ON deployment_steps`,
      );
      await f.db.$client.query(`DROP FUNCTION IF EXISTS ${fn}()`);
      await f.cleanup();
    }
  });

  it("process loss leaves running truth; a fresh service inspects instead of repeating", async () => {
    const f = await setup();
    try {
      await f.service.runPhase(f.deploymentId, "build");
      await f.db
        .update(schema.deploymentSteps)
        .set({ status: "running", finishedAt: null })
        .where(
          and(
            eq(schema.deploymentSteps.deploymentId, f.deploymentId),
            eq(schema.deploymentSteps.key, "build"),
          ),
        );
      expect(
        await new DeploymentService(f.db, f.phases).runPhase(
          f.deploymentId,
          "build",
        ),
      ).toBe("reconciling");
      expect(f.phases.build?.execute).toHaveBeenCalledOnce();
    } finally {
      await f.cleanup();
    }
  });

  it("activation completion racing newer desired truth cannot change active routing", async () => {
    const f = await setup();
    try {
      for (const key of deploymentStepKeys.slice(0, -1))
        await f.service.runPhase(f.deploymentId, key);
      vi.mocked(f.phases.activate.execute).mockImplementation(async () => {
        await f.db
          .update(schema.projects)
          .set({ desiredDeploymentId: null })
          .where(eq(schema.projects.id, f.projectId));
      });
      expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
        "stopped",
      );
      expect((await f.deployment())?.status).toBe("superseded");
      expect(
        (
          await f.db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, f.projectId))
        )[0]?.activeDeploymentId,
      ).toBeNull();
    } finally {
      await f.cleanup();
    }
  });
});

it("supersession cannot erase unresolved effects; cancellation of a safe failed step skips truthfully", async () => {
  const f = await setup();
  try {
    vi.mocked(f.phases.build.execute).mockRejectedValueOnce(
      new Error("unknown"),
    );
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
      "reconciling",
    );
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: null })
      .where(eq(schema.projects.id, f.projectId));
    expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
      "reconciling",
    );
    expect((await f.deployment())?.status).toBe("reconciling");
    vi.mocked(f.phases.build.reconcile).mockResolvedValue("retry_safe");
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe("failed");
    expect((await f.deployment())?.status).toBe("superseded");
    expect(await f.service.runPhase(f.deploymentId, "database")).toBe(
      "stopped",
    );
    expect(f.phases.database.execute).not.toHaveBeenCalled();
  } finally {
    await f.cleanup();
  }
  const cancelled = await setup();
  try {
    vi.mocked(cancelled.phases.build.execute).mockRejectedValueOnce(
      new DeploymentPhaseFailure("safe", new Error("settled")),
    );
    await cancelled.service.runPhase(cancelled.deploymentId, "build");
    await cancelled.db
      .update(schema.deployments)
      .set({ cancelRequestedAt: new Date() })
      .where(eq(schema.deployments.id, cancelled.deploymentId));
    expect(
      await cancelled.service.runPhase(cancelled.deploymentId, "build"),
    ).toBe("stopped");
    expect(await cancelled.step("build")).toMatchObject({
      status: "skipped",
      retrySafe: false,
      attempt: 1,
    });
  } finally {
    await cancelled.cleanup();
  }
});

it("unknown candidate work preserves a distinct prior active production deployment", async () => {
  const f = await setup();
  try {
    const [checkpoint] = await f.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (!checkpoint) throw new Error("Missing checkpoint");
    const priorCheckpoint = newUuidV7(),
      priorDeployment = newUuidV7();
    await f.db.insert(schema.developmentCheckpoints).values({
      ...checkpoint,
      id: priorCheckpoint,
      sequence: checkpoint.sequence + 1,
    });
    await f.db.insert(schema.deployments).values({
      id: priorDeployment,
      projectId: f.projectId,
      sourceCheckpointId: priorCheckpoint,
      status: "succeeded",
    });
    await f.db
      .update(schema.projects)
      .set({ activeDeploymentId: priorDeployment })
      .where(eq(schema.projects.id, f.projectId));
    vi.mocked(f.phases.build.execute).mockRejectedValueOnce(
      new Error("unknown_effect"),
    );
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
      "reconciling",
    );
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBe(priorDeployment);
  } finally {
    await f.cleanup();
  }
});

async function declareReleases(
  f: Awaited<ReturnType<typeof setup>>,
  count: number,
) {
  const [checkpoint] = await f.db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  if (!checkpoint) throw new Error("missing checkpoint");
  const ids = Array.from({ length: count }, () => newUuidV7());
  await f.db.insert(schema.developmentCheckpoints).values(
    ids.map((id, index) => ({
      ...checkpoint,
      id,
      sequence: checkpoint.sequence + index + 1,
    })),
  );
  const handles = await Promise.all(
    ids.map(() => createConnectedDatabase(inject("databaseUrl"))),
  );
  const connections = handles.map((handle) => handle.db);
  try {
    await Promise.all(
      ids.map((id, index) => {
        const connection = connections[index];
        if (!connection) throw new Error("missing connection");
        return connection.transaction(async (tx) => {
          await tx
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, f.projectId))
            .for("update");
          await declareCheckpointDeployment(tx, f.projectId, id);
        });
      }),
    );
  } finally {
    await Promise.all(handles.map((handle) => handle.close()));
  }
  const [project] = await f.db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, f.projectId));
  if (!project?.desiredDeploymentId) throw new Error("missing desired");
  return project.desiredDeploymentId;
}

it("coalesces concurrent checkpoint releases behind one running Project claim and admits only the latest", async () => {
  const f = await setup();
  const independentHandle = await createConnectedDatabase(
    inject("databaseUrl"),
  );
  const independent = independentHandle.db;
  const entered = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  let running: Promise<unknown> | undefined;
  try {
    vi.mocked(f.phases.build.execute).mockImplementationOnce(async () => {
      entered.resolve();
      await release.promise;
    });
    running = f.service.runPhase(f.deploymentId, "build").catch((error) => {
      entered.reject(error);
      throw error;
    });
    await entered.promise;
    const latest = await declareReleases(f, 12);
    const service = new DeploymentService(independent, f.phases);
    const rows = await f.db
      .select()
      .from(schema.deployments)
      .where(eq(schema.deployments.projectId, f.projectId));
    expect(
      rows.filter((row) => row.status === "queued").map((row) => row.id),
    ).toEqual([latest]);
    expect(rows.filter((row) => row.status === "superseded")).toHaveLength(11);
    expect(await service.admit(latest)).toBe("queued");
    expect(await service.runPhase(latest, "build")).toBe("reconciling");
    expect(f.phases.build.execute).toHaveBeenCalledOnce();
    for (const row of rows.filter((row) => row.status === "superseded")) {
      expect(await service.admit(row.id)).toBe("stopped");
      expect(await service.runPhase(row.id, "build")).toBe("stopped");
    }
    await expect(
      f.db
        .update(schema.deployments)
        .set({ status: "building" })
        .where(eq(schema.deployments.id, latest)),
    ).rejects.toMatchObject({
      cause: {
        code: "23505",
        constraint: "deployments_one_running_per_project",
      },
    });
    release.resolve();
    expect(await running).toBe("stopped");
    expect((await f.deployment())?.status).toBe("superseded");
    expect(await service.admit(latest)).toBe("ready");
    for (const key of deploymentStepKeys)
      expect(await service.runPhase(latest, key)).toBe("succeeded");
    const [project] = await f.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, f.projectId));
    expect(project?.activeDeploymentId).toBe(latest);
  } finally {
    release.resolve();
    try {
      await running;
    } finally {
      await independentHandle.close();
      await f.cleanup();
    }
  }
});

it("retains an uncertain claim across fresh services until exact old-effect settlement", async () => {
  const f = await setup();
  try {
    vi.mocked(f.phases.build.execute).mockRejectedValueOnce(
      new Error("lost process response"),
    );
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe(
      "reconciling",
    );
    const latest = await declareReleases(f, 3);
    const fresh = new DeploymentService(f.db, f.phases);
    expect(await fresh.admit(latest)).toBe("queued");
    expect(await fresh.runPhase(latest, "build")).toBe("reconciling");
    expect(await fresh.runPhase(f.deploymentId, "build")).toBe("reconciling");
    expect(await fresh.admit(latest)).toBe("queued");
    vi.mocked(f.phases.build.reconcile).mockResolvedValueOnce("succeeded");
    expect(await fresh.runPhase(f.deploymentId, "build")).toBe("stopped");
    expect(await fresh.admit(latest)).toBe("ready");
    expect(await fresh.runPhase(latest, "build")).toBe("succeeded");
    expect(f.phases.build.execute).toHaveBeenCalledTimes(2);
  } finally {
    await f.cleanup();
  }
});

it.each([true, false])(
  "source-only release skips D1 before attempts regardless of Project permission %s",
  async (enabled) => {
    const f = await setup(false);
    try {
      await f.db
        .update(schema.projects)
        .set({ databaseEnabled: enabled })
        .where(eq(schema.projects.id, f.projectId));
      for (const key of deploymentStepKeys) {
        expect(await f.service.runPhase(f.deploymentId, key)).toBe("succeeded");
        if (key === "database" || key === "migrate") {
          expect(await f.step(key)).toMatchObject({
            status: "skipped",
            attempt: 0,
            startedAt: null,
            errorCode: null,
            retrySafe: false,
          });
          expect(f.phases[key].execute).not.toHaveBeenCalled();
          expect(f.phases[key].reconcile).not.toHaveBeenCalled();
        }
      }
      expect((await f.deployment())?.status).toBe("succeeded");
      expect(
        await f.db
          .select()
          .from(schema.productionDatabases)
          .where(eq(schema.productionDatabases.projectId, f.projectId)),
      ).toEqual([]);
      expect(
        await f.db
          .select()
          .from(schema.productionMigrationRuns)
          .where(eq(schema.productionMigrationRuns.projectId, f.projectId)),
      ).toEqual([]);
    } finally {
      await f.cleanup();
    }
  },
);

it("canonical lazy composition skips D1 with no provider credentials", async () => {
  const f = await setup(false);
  try {
    expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
    const service = new DeploymentService(
      f.db,
      createDeploymentPhases(f.db, {} as Env, f.deploymentId),
    );
    for (const key of ["database", "migrate"] as const) {
      expect(await service.runPhase(f.deploymentId, key)).toBe("succeeded");
      expect(
        await new DeploymentService(f.db).runPhase(f.deploymentId, key),
      ).toBe("succeeded");
      expect(await f.step(key)).toMatchObject({
        status: "skipped",
        attempt: 0,
      });
    }
  } finally {
    await f.cleanup();
  }
});
