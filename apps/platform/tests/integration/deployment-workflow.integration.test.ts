import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { build } from "esbuild";
import { Miniflare, Response as MiniflareResponse } from "miniflare";
import { expect, inject, it } from "vitest";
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
  } = {},
) {
  const f = await fixture(inject("databaseUrl"));
  let worker: Miniflare | undefined;
  let instance: WorkflowInstance | undefined;
  try {
    await f.db
      .update(schema.developmentCheckpoints)
      .set({ reason: "manual" })
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: options.superseded ? null : f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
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
              DeploymentProof: { type: "workflow", name: "deployment-proof" },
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
                  expect(id).toBe(f.deploymentId);
                  if (!key) throw new Error("Invalid phase");
                  if (operation === "inspect")
                    return new MiniflareResponse(null, {
                      status: effects.has(key) ? 200 : 503,
                    });
                  calls.push(key);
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
      instance,
      calls,
      product,
      cleanup: async () => {
        try {
          await instance?.delete();
        } finally {
          try {
            await worker?.dispose();
          } finally {
            await f.cleanup();
          }
        }
      },
    };
  } catch (error) {
    try {
      await instance?.delete();
    } finally {
      try {
        await worker?.dispose();
      } finally {
        await f.cleanup();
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
