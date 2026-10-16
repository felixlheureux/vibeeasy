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
import { expect, inject, it, vi } from "vitest";
import { DeploymentService } from "../../src/deployments/service.js";
import {
  WorkflowControl,
  type WorkflowOperation,
} from "../../src/workflows/control.js";
import { fixture } from "./support/production-migration-fixture.js";

let deploymentWorkerSource: Promise<string> | undefined;

function getDeploymentWorkerSource(): Promise<string> {
  if (deploymentWorkerSource) return deploymentWorkerSource;
  deploymentWorkerSource = build({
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
  }).then((bundle) => {
    const output = bundle.outputFiles[0];
    if (!output) throw new Error("Missing deployment proof bundle");
    return output.text;
  });
  return deploymentWorkerSource;
}

async function setup(
  options: {
    failure?: "safe" | "unknown";
    superseded?: boolean;
    automatic?: boolean;
    blocked?: boolean;
    hold?: boolean;
    fault?:
      | "admission"
      | "phase"
      | "admission_cleanup"
      | "phase_cleanup"
      | "cleanup"
      | "inspect"
      | "provider_cleanup";
    sinkFailure?: boolean;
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
    const diagnostics: Record<string, unknown>[] = [];
    const envelopes: string[] = [];
    const calls: string[] = [];
    const inspections: string[] = [];
    const workerInspections: string[] = [];
    const effects = new Set<string>();
    let fail = options.failure;
    const workerSource = await getDeploymentWorkerSource();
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
              modules: { "index.js": { type: "esm", contents: workerSource } },
            },
            env: {
              VIBEEASY_ENVIRONMENT: { type: "text", value: "local" },
              VIBEEASY_RELEASE: { type: "text", value: "447-local-candidate" },
              SENTRY_PLATFORM_DSN: {
                type: "text",
                value: "https://public@diagnostic.invalid/1",
              },
              FAULT: { type: "text", value: options.fault ?? "" },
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
                  if (new URL(request.url).pathname === "/diagnostic") {
                    diagnostics.push(
                      (await request.json()) as Record<string, unknown>,
                    );
                    return new MiniflareResponse(null, { status: 204 });
                  }
                  const [, id, key, operation] = new URL(
                    request.url,
                  ).pathname.split("/");
                  if (!id) throw new Error("Invalid deployment");
                  expect(id).toBe(f.deploymentId);
                  if (!key) throw new Error("Invalid phase");
                  if (operation === "inspect") {
                    workerInspections.push(key);
                    return new MiniflareResponse(null, {
                      status:
                        options.fault === "inspect"
                          ? 502
                          : effects.has(key)
                            ? 200
                            : 503,
                    });
                  }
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
          dev: {
            outboundService: {
              type: "fetcher",
              handler: async (request) => {
                envelopes.push(await request.text());
                return new MiniflareResponse(null, {
                  status: options.sinkFailure ? 503 : 200,
                });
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
    const restart = vi.spyOn(control, "restartFrom");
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
      restart,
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
            reconcile: async (context) => {
              expect(context.deploymentId).toBe(f.deploymentId);
              expect(context.projectId).toBe(f.projectId);
              inspections.push("database");
              return effects.has("database") ? "succeeded" : "unknown";
            },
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
      inspections,
      workerInspections,
      diagnostics,
      envelopes,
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
    const cleanupErrors: unknown[] = [];
    try {
      await instance?.delete();
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError);
    }
    try {
      await worker?.dispose();
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError);
    }
    try {
      await cleanupDomain();
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError);
    }
    if (cleanupErrors.length)
      throw new AggregateError(
        [error, ...cleanupErrors],
        "Deployment Workflow setup and cleanup failed",
      );
    throw error;
  }
}

it("actual Workflow unknown effect blocks its suffix, then reconciles exact identity without replay", async () => {
  const f = await setup({ failure: "unknown" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "database"]);
    await f.control.restartFrom(f.deploymentId, { name: "database" });
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.workerInspections).toEqual(["database"]);
    expect(f.inspections).toEqual([]);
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

it("public safe retry restarts only the failed Workflow suffix and reuses PostgreSQL success", async () => {
  const f = await setup({ failure: "safe" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("failed");
    expect(f.calls).toEqual(["build", "database"]);
    await f.controls.retry(...f.selectors);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.restart).toHaveBeenCalledExactlyOnceWith(f.deploymentId, {
      name: "database",
      type: "do",
    });
    expect(f.inspections).toEqual([]);
    expect((await f.controls.inspect(...f.selectors)).status).toBe("succeeded");
    expect((await f.product())?.status).toBe("succeeded");
    expect(f.calls).toEqual([
      "build",
      "database",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    // A whole-instance restart clears Workflow cache; durable success still blocks effects.
    await f.instance.restart();
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect((await f.product())?.status).toBe("succeeded");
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
    expect(rows.find((row) => row.key === "build")?.attempt).toBe(1);
    expect(rows.find((row) => row.key === "database")?.attempt).toBe(2);
    await f.controls.retry(...f.selectors);
    await f.controls.cancel(...f.selectors);
    expect(f.restart).toHaveBeenCalledTimes(1);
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
  } finally {
    await f.cleanup();
  }
});

it("public retry reconciles the exact unknown database effect before restarting the Workflow suffix", async () => {
  const f = await setup({ failure: "unknown" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "database"]);
    await f.controls.retry(...f.selectors);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    expect(f.restart).toHaveBeenCalledExactlyOnceWith(f.deploymentId, {
      name: "database",
      type: "do",
    });
    expect(f.inspections).toEqual(["database"]);
    expect(f.workerInspections).toEqual([]);
    expect((await f.product())?.status).toBe("succeeded");
    expect((await f.controls.inspect(...f.selectors)).status).toBe("succeeded");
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

it.each(["admission", "phase", "admission_cleanup", "phase_cleanup"] as const)(
  "captures %s before actual nonretryable Workflow mapping without replay",
  async (fault) => {
    const f = await setup({ fault, automatic: true, sinkFailure: true });
    try {
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      await expect
        .poll(
          () =>
            f.diagnostics.filter((r) => r.event === "platform.error").length,
        )
        .toBe(1);
      const record = f.diagnostics.find((r) => r.event === "platform.error");
      expect(record).toMatchObject({
        operation_id: f.deploymentId,
        deployment_id: formatDeploymentId(f.deploymentId),
        release: "447-local-candidate",
        phase: fault.startsWith("phase") ? "build" : "admission",
      });
      const evidence = JSON.stringify(record);
      expect(evidence).toContain("distinct_nested_database_reason");
      expect(evidence).toContain("proofAction");
      expect(evidence).toContain("index.js:");
      expect(evidence).not.toContain("workflow-secret-canary");
      if (fault.endsWith("_cleanup"))
        expect(evidence).toContain("distinct_cleanup_close_rejection");
      expect(f.calls).toEqual([]);
      expect((await f.product())?.status).toBe(
        fault === "admission" || fault === "admission_cleanup"
          ? "queued"
          : "building",
      );
      const status = await f.instance.status();
      // Pinned workerd replaces the step's terminal label at instance status;
      // the original exception must already have reached the owning sink.
      expect(status.error?.message).toContain("NonRetryableError");
      await expect.poll(() => f.envelopes.length).toBe(1);
      expect(f.envelopes[0]).toContain("distinct_nested_database_reason");
      await expect
        .poll(() =>
          f.diagnostics.some((r) => r.event === "telemetry.delivery_failed"),
        )
        .toBe(true);
    } finally {
      await f.cleanup();
    }
  },
);

it("reports admission close failure without turning a completed Workflow into a retry", async () => {
  const f = await setup({
    fault: "cleanup",
    automatic: true,
    sinkFailure: true,
  });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("complete");
    await expect
      .poll(
        () => f.diagnostics.filter((r) => r.event === "platform.error").length,
      )
      .toBe(1);
    const record = f.diagnostics.find((r) => r.event === "platform.error");
    expect(record).toMatchObject({
      phase: "database_cleanup",
      operation_id: f.deploymentId,
      deployment_id: formatDeploymentId(f.deploymentId),
    });
    const evidence = JSON.stringify(record);
    expect(evidence).toContain("distinct_cleanup_close_rejection");
    expect(evidence).toContain("db.$client.end");
    expect((await f.product())?.status).toBe("succeeded");
    expect(f.calls).toEqual([
      "build",
      "database",
      "migrate",
      "publish",
      "health",
      "activate",
    ]);
    await expect.poll(() => f.envelopes.length).toBe(1);
    expect(f.envelopes[0]).toContain("distinct_cleanup_close_rejection");
  } finally {
    await f.cleanup();
  }
});

it("captures phase execution and failed exact observation once each while preserving PostgreSQL reconciliation fences", async () => {
  const f = await setup({ failure: "unknown", fault: "inspect" });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await expect
      .poll(
        () => f.diagnostics.filter((r) => r.event === "platform.error").length,
      )
      .toBe(1);
    const first = f.diagnostics.find((r) => r.event === "platform.error");
    expect(first).toMatchObject({
      project_id: formatProjectId(f.projectId),
      deployment_id: formatDeploymentId(f.deploymentId),
      phase: "database",
      "exception.message": "controlled_unknown_outcome",
    });
    await f.control.restartFrom(f.deploymentId, { name: "database" });
    await expect
      .poll(
        () => f.diagnostics.filter((r) => r.event === "platform.error").length,
      )
      .toBe(2);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    const second = f.diagnostics.filter((r) => r.event === "platform.error")[1];
    expect(second).toMatchObject({
      phase: "database.inspect",
      "exception.message": "distinct_phase_inspection_failure",
      project_id: formatProjectId(f.projectId),
      operation_id: f.deploymentId,
    });
    expect(second?.error_id).not.toBe(first?.error_id);
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "database"]);
    const rows = await f.db
      .select()
      .from(schema.deploymentSteps)
      .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId));
    expect(rows.find((r) => r.key === "database")).toMatchObject({
      status: "reconciling",
      attempt: 1,
      retrySafe: false,
    });
  } finally {
    await f.cleanup();
  }
});

it("captures a settled unknown provider failure plus close rejection together without dedupe hiding cleanup", async () => {
  const f = await setup({
    failure: "unknown",
    fault: "provider_cleanup",
    automatic: true,
  });
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await expect
      .poll(
        () => f.diagnostics.filter((r) => r.event === "platform.error").length,
      )
      .toBe(1);
    const record = f.diagnostics.find((r) => r.event === "platform.error");
    expect(record).toMatchObject({
      phase: "database",
      project_id: formatProjectId(f.projectId),
      operation_id: f.deploymentId,
    });
    const evidence = JSON.stringify(record);
    expect(evidence).toContain("controlled_unknown_outcome");
    expect(evidence).toContain("distinct_cleanup_close_rejection");
    expect(evidence).toContain("database_cleanup");
    await expect.poll(() => f.envelopes.length).toBe(1);
    expect(f.envelopes[0]).toContain("controlled_unknown_outcome");
    expect(f.envelopes[0]).toContain("distinct_cleanup_close_rejection");
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "database"]);
  } finally {
    await f.cleanup();
  }
});
