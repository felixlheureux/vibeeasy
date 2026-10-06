import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  type ProductionRoute,
  productionRouteBody,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";
import {
  DeploymentActivation,
  type RouteObservation,
} from "../../src/deployments/activation.js";
import { productionHealthPhase } from "../../src/deployments/health.js";
import { declareCheckpointDeployment } from "../../src/deployments/intent.js";
import {
  DeploymentPhaseFailure,
  DeploymentService,
} from "../../src/deployments/service.js";
import { activationReceipt } from "./support/activation-receipt.js";
import { publicationFixture } from "./support/publication-fixture.js";

async function setup() {
  const f = await publicationFixture(inject("databaseUrl"));
  try {
    await f.deploymentService.runPhase(f.deploymentId, "publish");
    const [checkpoint] = await f.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (!checkpoint) throw new Error("Missing checkpoint");
    const priorId = newUuidV7(),
      priorCheckpoint = newUuidV7();
    await f.db.insert(schema.developmentCheckpoints).values({
      ...checkpoint,
      id: priorCheckpoint,
      sequence: checkpoint.sequence + 1,
    });
    await f.db.insert(schema.deployments).values({
      id: priorId,
      projectId: f.projectId,
      sourceCheckpointId: priorCheckpoint,
      status: "succeeded",
    });
    await activationReceipt(f.db, {
      ...f.context,
      deploymentId: priorId,
      checkpointId: priorCheckpoint,
    });
    await f.db
      .update(schema.deploymentActivations)
      .set({ confirmedAt: new Date() })
      .where(eq(schema.deploymentActivations.deploymentId, priorId));
    await f.db
      .update(schema.projects)
      .set({ activeDeploymentId: priorId })
      .where(eq(schema.projects.id, f.projectId));
    const [candidate] = await f.db
      .select()
      .from(schema.deploymentCandidates)
      .where(eq(schema.deploymentCandidates.deploymentId, priorId));
    if (!candidate) throw new Error("Missing prior candidate");
    const initial: RouteObservation = {
      route: {
        version: "1",
        project: formatProjectId(f.projectId),
        deployment: (await import("@vibeeasy/contracts")).formatDeploymentId(
          priorId,
        ),
        script: candidate.scriptName,
        fingerprint: candidate.artifactFingerprint,
        generation: "1",
      },
      etag: `fixture-${priorId}`,
    };
    let serving: RouteObservation | null = initial;
    const inspect = vi.fn(
      async (_project: string, _signal: AbortSignal) => serving,
    );
    const replace = vi.fn(
      async (
        route: ProductionRoute,
        expected: string | null,
        _signal: AbortSignal,
      ) => {
        if ((serving?.etag ?? null) !== expected)
          throw new Error("CAS conflict");
        serving = { route, etag: productionRouteBody(route) };
      },
    );
    const probe = vi.fn(async (_candidate: string, _signal: AbortSignal) => {});
    const verified = vi.spyOn(f.publisher, "verifiedCandidate");
    const activation = new DeploymentActivation(
      f.db,
      f.publisher,
      { inspect, replace },
      DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
    );
    const service = new DeploymentService(f.db, {
      health: productionHealthPhase(
        f.publisher,
        { verify: probe },
        DEFAULT_RUNTIME_CONFIG.deployments,
      ),
      activate: activation,
    });
    const project = async () =>
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0];
    const deployment = async () =>
      (
        await f.db
          .select()
          .from(schema.deployments)
          .where(eq(schema.deployments.id, f.deploymentId))
      )[0];
    return {
      ...f,
      priorId,
      initial,
      activation,
      service,
      probe,
      verified,
      inspect,
      replace,
      project,
      deployment,
      serving: () => serving,
    };
  } catch (error) {
    await f.cleanup();
    throw error;
  }
}

async function newerRelease(f: Awaited<ReturnType<typeof setup>>) {
  const [checkpoint] = await f.db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  if (!checkpoint) throw new Error("Missing checkpoint");
  const id = newUuidV7();
  await f.db
    .insert(schema.developmentCheckpoints)
    .values({ ...checkpoint, id, sequence: checkpoint.sequence + 2 });
  return f.db.transaction(async (tx) => {
    await tx
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, f.projectId))
      .for("update");
    await declareCheckpointDeployment(tx, f.projectId, id);
    const [project] = await tx
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, f.projectId));
    if (!project?.desiredDeploymentId)
      throw new Error("Missing desired intent");
    return project.desiredDeploymentId;
  });
}

it("healths exact B while A serves, then confirms route generation and success atomically", async () => {
  const f = await setup();
  try {
    expect(await f.service.runPhase(f.deploymentId, "health")).toBe(
      "succeeded",
    );
    expect(f.probe).toHaveBeenCalledWith(
      (await f.candidate())?.scriptName,
      expect.any(AbortSignal),
    );
    expect(f.serving()).toEqual(f.initial);
    expect((await f.project())?.activeDeploymentId).toBe(f.priorId);
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "succeeded",
    );
    expect(f.serving()?.route.generation).toBe("2");
    expect(f.serving()?.route.script).toBe((await f.candidate())?.scriptName);
    expect((await f.project())?.activeDeploymentId).toBe(f.deploymentId);
    expect((await f.deployment())?.status).toBe("succeeded");
    expect(f.provider.upload).toHaveBeenCalledOnce();
    await expect(
      f.replace(f.initial.route, f.initial.etag, new AbortController().signal),
    ).rejects.toThrow("CAS");
  } finally {
    await f.cleanup();
  }
});
it("failed health leaves A serving and prevents route admission", async () => {
  const f = await setup();
  try {
    f.probe.mockRejectedValue(
      new DeploymentPhaseFailure("safe", new Error("health failed")),
    );
    expect(await f.service.runPhase(f.deploymentId, "health")).toBe("failed");
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe("failed");
    expect(f.replace).not.toHaveBeenCalled();
    expect(f.serving()).toEqual(f.initial);
    expect((await f.project())?.activeDeploymentId).toBe(f.priorId);
  } finally {
    await f.cleanup();
  }
});
it.each(["during_health", "before_admission"])(
  "supersession %s never changes A",
  async (when) => {
    const f = await setup();
    try {
      let next: string | undefined;
      const supersede = async () => {
        next = await newerRelease(f);
      };
      if (when === "during_health")
        f.probe.mockImplementation(async () => {
          await supersede();
        });
      expect(await f.service.runPhase(f.deploymentId, "health")).toBe(
        when === "during_health" ? "stopped" : "succeeded",
      );
      if (when === "before_admission")
        f.inspect.mockImplementationOnce(async () => {
          await supersede();
          return f.initial;
        });
      expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
        when === "during_health" ? "stopped" : "failed",
      );
      expect((await f.deployment())?.status).toBe("superseded");
      expect((await f.project())?.desiredDeploymentId).toBe(next);
      expect(next).toBeDefined();
      expect(f.replace).not.toHaveBeenCalled();
      expect(f.serving()).toEqual(f.initial);
    } finally {
      await f.cleanup();
    }
  },
);
it.each(["desired_changes", "cancelled", "lost_route_response"])(
  "%s after admission reconciles serving B without rollback or repeat",
  async (kind) => {
    const f = await setup();
    try {
      await f.service.runPhase(f.deploymentId, "health");
      const replace = f.replace.getMockImplementation();
      if (!replace) throw new Error("Missing replace");
      f.replace.mockImplementationOnce(async (...args) => {
        if (kind === "desired_changes") await newerRelease(f);
        if (kind === "cancelled")
          await f.db
            .update(schema.deployments)
            .set({ cancelRequestedAt: new Date() })
            .where(eq(schema.deployments.id, f.deploymentId));
        await replace(...args);
        if (kind === "lost_route_response")
          throw new Error("lost route response");
      });
      expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
        kind === "lost_route_response" ? "reconciling" : "succeeded",
      );
      if (kind === "lost_route_response")
        expect((await f.project())?.activeDeploymentId).toBe(f.priorId);
      expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
        "succeeded",
      );
      expect((await f.project())?.activeDeploymentId).toBe(f.deploymentId);
      expect((await f.deployment())?.status).toBe("succeeded");
      expect(f.replace).toHaveBeenCalledOnce();
      expect(f.probe).toHaveBeenCalledOnce();
    } finally {
      await f.cleanup();
    }
  },
);
it("unknown route write cannot be repeated or release the Project activation fence", async () => {
  const f = await setup();
  try {
    await f.service.runPhase(f.deploymentId, "health");
    f.replace.mockRejectedValueOnce(new Error("unknown PUT"));
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "reconciling",
    );
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "reconciling",
    );
    expect(f.replace).toHaveBeenCalledOnce();
    expect((await f.project())?.activeDeploymentId).toBe(f.priorId);
    expect(f.serving()).toEqual(f.initial);
  } finally {
    await f.cleanup();
  }
});
it("R2 success plus DB confirmation rejection retains A business truth and resumes by exact route inspection", async () => {
  const f = await setup();
  const constraint = `fixture_${f.deploymentId.replaceAll("-", "")}`;
  try {
    await f.service.runPhase(f.deploymentId, "health");
    await f.db.execute(
      sql.raw(
        `ALTER TABLE deployments ADD CONSTRAINT "${constraint}" CHECK (id <> '${f.deploymentId}' OR status <> 'succeeded')`,
      ),
    );
    await expect(
      f.service.runPhase(f.deploymentId, "activate"),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    expect(f.serving()?.route.script).toBe((await f.candidate())?.scriptName);
    expect((await f.project())?.activeDeploymentId).toBe(f.priorId);
    expect((await f.deployment())?.status).toBe("reconciling");
    await f.db.execute(
      sql.raw(`ALTER TABLE deployments DROP CONSTRAINT "${constraint}"`),
    );
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "succeeded",
    );
    expect((await f.project())?.activeDeploymentId).toBe(f.deploymentId);
    expect(f.replace).toHaveBeenCalledOnce();
    expect(f.verified).toHaveBeenCalledTimes(2);
  } finally {
    await f.db.execute(
      sql.raw(
        `ALTER TABLE deployments DROP CONSTRAINT IF EXISTS "${constraint}"`,
      ),
    );
    await f.cleanup();
  }
});
it("a lost actual activation commit response reconciles from PostgreSQL without provider work", async () => {
  const f = await setup();
  try {
    await f.service.runPhase(f.deploymentId, "health");
    let lost = false;
    const db = new Proxy(f.db, {
      get(target, key) {
        if (key !== "transaction") return Reflect.get(target, key);
        return async (...args: Parameters<typeof f.db.transaction>) => {
          const result = await f.db.transaction(...args);
          if (result === "succeeded" && !lost) {
            lost = true;
            throw new Error("lost DB commit response");
          }
          return result;
        };
      },
    });
    await expect(
      new DeploymentService(db, { activate: f.activation }).runPhase(
        f.deploymentId,
        "activate",
      ),
    ).rejects.toMatchObject({ code: "deployment.failed" });
    expect((await f.project())?.activeDeploymentId).toBe(f.deploymentId);
    expect((await f.deployment())?.status).toBe("succeeded");
    expect(await f.service.runPhase(f.deploymentId, "activate")).toBe(
      "succeeded",
    );
    expect(f.replace).toHaveBeenCalledOnce();
    expect(f.verified).toHaveBeenCalledTimes(2);
  } finally {
    await f.cleanup();
  }
});
