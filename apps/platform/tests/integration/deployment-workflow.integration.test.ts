import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import {
  formatDeploymentId,
  formatProjectId,
  newUuidV7,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { build } from "esbuild";
import { Miniflare, Response as MiniflareResponse } from "miniflare";
import { expect, inject, it } from "vitest";
import { DeploymentService } from "../../src/deployments/service.js";
import {
  WorkflowControl,
  type WorkflowOperation,
} from "../../src/workflows/control.js";
import { fixture } from "./support/production-migration-fixture.js";

async function setup(
  options: {
    failure?: "safe" | "unknown";
    superseded?: boolean;
    automatic?: boolean;
    blocked?: boolean;
    hold?: boolean;
  } = {},
) {
  const f = await fixture(inject("databaseUrl"));
  const actor = { userId: newUuidV7() };
  const release = Promise.withResolvers<void>(),
    entered = Promise.withResolvers<void>();
  const cleanupDomain = async () => {
    try {
      await f.db.delete(schema.user).where(eq(schema.user.id, actor.userId));
    } finally {
      await f.cleanup();
    }
  };
  let worker: Miniflare | undefined;
  let instance: WorkflowInstance | undefined;
  try {
    await f.db.insert(schema.user).values({
      id: actor.userId,
      name: "Workflow owner",
      email: `${actor.userId}@example.invalid`,
    });
    await f.db.insert(schema.workspaceMembers).values({
      workspaceId: f.workspaceId,
      userId: actor.userId,
      role: "owner",
    });
    await f.db
      .update(schema.developmentCheckpoints)
      .set({ reason: "manual" })
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: options.superseded ? null : f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    let blockerId: string | undefined;
    if (options.blocked) {
      const [checkpoint] = await f.db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
      if (!checkpoint) throw new Error("missing checkpoint");
      const checkpointId = newUuidV7();
      blockerId = newUuidV7();
      await f.db
        .insert(schema.developmentCheckpoints)
        .values({ ...checkpoint, id: checkpointId, sequence: 2 });
      await f.db.insert(schema.deployments).values({
        id: blockerId,
        projectId: f.projectId,
        sourceCheckpointId: checkpointId,
        status: "building",
        startedAt: new Date(),
      });
    }
    const calls: string[] = [];
    const effects = new Set<string>();
    let fail = options.failure;
    const bundle = await build({
      entryPoints: [
        new URL("./support/deployment-workflow-worker.ts", import.meta.url)
          .pathname,
      ],
      bundle: true,
      write: false,
      format: "esm",
      platform: "node",
      conditions: ["workerd", "worker", "browser"],
      external: ["node:*", "cloudflare:*"],
      banner: {
        js: 'import { createRequire } from "node:module"; const require = createRequire("/index.js");',
      },
    });
    const output = bundle.outputFiles[0];
    if (!output) throw new Error("Missing deployment proof bundle");
    worker = new Miniflare({
      workers: [
        {
          config: {
            name: "deployment-proof",
            compatibilityDate: "2026-09-21",
            compatibilityFlags: ["nodejs_compat"],
            exports: {
              DeploymentProof: {
                type: "workflow",
                name: "deployment-proof",
                concurrency: {
                  limit:
                    DEFAULT_QUOTA_POLICY.deployments.maxConcurrentDeployments,
                },
              },
            },
            manifest: {
              mainModule: "index.js",
              modules: { "index.js": { type: "esm", contents: output.text } },
            },
            env: {
              VIBEEASY_ENVIRONMENT: { type: "text", value: "local" },
              AUTOMATIC_RETRY: {
                type: "text",
                value: options.automatic ? "yes" : "no",
              },
              HYPERDRIVE: {
                type: "hyperdrive",
                id: "1".repeat(32),
                dev: { connectionString: inject("databaseUrl") },
              },
              RELEASE: {
                type: "workflow",
                name: "deployment-proof",
                worker: "deployment-proof",
                exportName: "DeploymentProof",
              },
              PHASES: {
                type: "fetcher",
                handler: async (request) => {
                  const [, id, key, operation] = new URL(
                    request.url,
                  ).pathname.split("/");
                  if (!id) throw new Error("Invalid deployment");
                  expect(id).toBe(f.deploymentId);
                  if (!key) throw new Error("Invalid phase");
                  if (operation === "inspect")
                    return new MiniflareResponse(null, {
                      status: effects.has(key) ? 200 : 503,
                    });
                  calls.push(key);
                  if (options.hold && key === "build") {
                    entered.resolve();
                    await release.promise;
                  }
                  if (key === "database" && fail) {
                    const failure = fail;
                    fail = undefined;
                    if (failure === "unknown") effects.add(key);
                    return new MiniflareResponse(null, {
                      status: failure === "safe" ? 409 : 503,
                    });
                  }
                  effects.add(key);
                  return new MiniflareResponse(null, { status: 200 });
                },
              },
            },
          },
        },
      ],
    });
    const bindings = await worker.getBindings<{
      RELEASE: Workflow<WorkflowOperation>;
    }>("deployment-proof");
    const control = new WorkflowControl(bindings.RELEASE, "deployment");
    const started = await control.start({
      operationId: f.deploymentId,
      version: 1,
    });
    instance = await bindings.RELEASE.get(started.instanceId);
    const product = async () =>
      (
        await f.db
          .select()
          .from(schema.deployments)
          .where(eq(schema.deployments.id, f.deploymentId))
      )[0];
    return {
      ...f,
      control,
      selectors: [
        actor,
        formatProjectId(f.projectId),
        formatDeploymentId(f.deploymentId),
      ] as const,
      controls: new DeploymentService(
        f.db,
        {
          database: {
            execute: async () => {
              throw new Error("control_cannot_execute_phase");
            },
            reconcile: async () =>
              effects.has("database") ? "succeeded" : "unknown",
          },
        },
        undefined,
        control,
      ),
      entered: entered.promise,
      release: () => release.resolve(),
      blockerId,
      instance,
      calls,
      product,
      cleanup: async () => {
        release.resolve();
        try {
          await instance?.delete();
        } finally {
          try {
            await worker?.dispose();
          } finally {
            await cleanupDomain();
          }
        }
      },
    };
  } catch (error) {
    release.resolve();
    try {
      await instance?.delete();
    } finally {
      try {
        await worker?.dispose();
      } finally {
        await cleanupDomain();
      }
    }
    throw error;
  }
}

it("actual deployment Workflow restarts only a safe failed suffix with PostgreSQL success reuse", async () => {
  const f = await setup({ failure: "safe" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("failed");
    expect(f.calls).toEqual(["build", "database"]);
    await f.control.restartFrom(f.deploymentId, { name: "database" });
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.calls).toEqual([
      "build",
      "database",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    expect((await f.product())?.status).toBe("succeeded");
    // Restart all steps: DB success survives cache deletion and never repeats effects.
    await f.instance.restart();
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.calls).toHaveLength(7);
    const rows = await f.db
      .select()
      .from(schema.deploymentSteps)
      .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId));
    expect(rows.find((row) => row.key === "build")?.attempt).toBe(1);
    expect(rows.find((row) => row.key === "database")?.attempt).toBe(2);
  } finally {
    await f.cleanup();
  }
});

it("actual Workflow unknown effect blocks its suffix, then reconciles exact identity without replay", async () => {
  const f = await setup({ failure: "unknown" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "database"]);
    await f.control.restartFrom(f.deploymentId, { name: "database" });
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.calls).toEqual([
      "build",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    expect((await f.product())?.status).toBe("succeeded");
  } finally {
    await f.cleanup();
  }
});

it("Workflow completes superseded intent without any phase; execution complete cannot imply product success", async () => {
  const f = await setup({ superseded: true });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.calls).toEqual([]);
    expect((await f.product())?.status).toBe("superseded");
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

it("actual step retry re-enters a settled safe failure and preserves earlier PostgreSQL success", async () => {
  const f = await setup({ failure: "safe", automatic: true });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.calls).toEqual([
      "build",
      "database",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    const rows = await f.db
      .select()
      .from(schema.deploymentSteps)
      .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId));
    expect(rows.find((row) => row.key === "database")).toMatchObject({
      status: "succeeded",
      attempt: 2,
    });
    expect(rows.find((row) => row.key === "build")).toMatchObject({
      status: "succeeded",
      attempt: 1,
    });
  } finally {
    await f.cleanup();
  }
});

it("actual Workflow exhausts only contention retries with queued truth and restarts after claim settlement", async () => {
  const f = await setup({ blocked: true });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect(await f.product()).toMatchObject({
      status: "queued",
      startedAt: null,
    });
    expect(f.calls).toEqual([]);
    if (!f.blockerId) throw new Error("missing blocker");
    // A prior claim between phases can settle supersession without another provider effect.
    expect(
      await new DeploymentService(f.db, {}).runPhase(f.blockerId, "build"),
    ).toBe("stopped");
    await f.control.restartFrom(f.deploymentId, { name: "admission" });
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect((await f.product())?.status).toBe("succeeded");
    expect(f.calls).toEqual([
      "build",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
  } finally {
    await f.cleanup();
  }
});

it("public safe retry selects the failed database step in an actual retained Workflow", async () => {
  const f = await setup({ failure: "safe" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await f.controls.retry(...f.selectors);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect((await f.controls.inspect(...f.selectors)).status).toBe("succeeded");
    expect(f.calls).toEqual([
      "build",
      "database",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    await f.controls.retry(...f.selectors);
    await f.controls.cancel(...f.selectors);
    expect(f.calls).toHaveLength(7);
  } finally {
    await f.cleanup();
  }
});

it("public retry reconciles a known exact database effect before restarting the actual Workflow suffix", async () => {
  const f = await setup({ failure: "unknown" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await f.controls.retry(...f.selectors);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect((await f.product())?.status).toBe("succeeded");
    expect(f.calls).toEqual([
      "build",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
  } finally {
    await f.cleanup();
  }
});

it("public cancellation terminates an actual admission-waiting Workflow without provider phases", async () => {
  const f = await setup({ blocked: true });
  try {
    expect((await f.controls.cancel(...f.selectors)).status).toBe("cancelled");
    await expect
      .poll(() => f.control.status(f.deploymentId))
      .toBe("terminated");
    expect(f.calls).toEqual([]);
    expect((await f.controls.cancel(...f.selectors)).status).toBe("cancelled");
  } finally {
    await f.cleanup();
  }
});

it("actual live Workflow callback settles cancellation cooperatively before the next provider phase", async () => {
  const f = await setup({ hold: true });
  try {
    await f.entered;
    expect((await f.controls.cancel(...f.selectors)).status).toBe(
      "cancel_requested",
    );
    f.release();
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect((await f.product())?.status).toBe("cancelled");
    expect(f.calls).toEqual(["build"]);
  } finally {
    f.release();
    await f.cleanup();
  }
});
