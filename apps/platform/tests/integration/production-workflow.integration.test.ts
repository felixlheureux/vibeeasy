import { newUuidV7 } from "@vibeeasy/contracts";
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

const files = [
  { name: "0001_notes.sql", sql: "CREATE TABLE notes(id integer);" },
  { name: "0002_other.sql", sql: "CREATE TABLE other(id integer);" },
];
type Fault =
  | "database"
  | "admitted"
  | "unadmitted"
  | "partial"
  | "supersede"
  | "cancel"
  | "supersede-migration"
  | "cancel-migration";

let productionWorkerSource: Promise<string> | undefined;

function getProductionWorkerSource(): Promise<string> {
  if (productionWorkerSource) return productionWorkerSource;
  productionWorkerSource = build({
    entryPoints: [
      new URL("./support/production-workflow-worker.ts", import.meta.url)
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
    if (!output) throw new Error("Missing Workflow bundle");
    return output.text;
  });
  return productionWorkerSource;
}

async function setup(
  fault?: Fault,
  publication?: "success" | "lost",
  databaseRequired = true,
) {
  const f = await fixture(inject("databaseUrl"), { databaseRequired });
  let worker: Miniflare | undefined;
  let instance: WorkflowInstance | undefined;
  try {
    await f.db
      .update(schema.developmentCheckpoints)
      .set({ reason: "manual" })
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    await f.db
      .delete(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    const workerSource = await getProductionWorkerSource();
    const calls: string[] = [];
    let database:
      | {
          uuid: string;
          name: string;
          jurisdiction: string;
          read_replication: { mode: string };
          version: string;
        }
      | undefined;
    let ledger: string[] = [];
    let uploaded:
      | { metadata: { tags: string[]; bindings: unknown[] }; source: string }
      | undefined;
    let unknownDatabase = false;
    let denyAdmission = fault === "unadmitted";
    let ledgerUnavailable = false;
    const envelope = (result: unknown) =>
      MiniflareResponse.json({ success: true, result });
    worker = new Miniflare({
      workers: [
        {
          config: {
            name: "production-proof",
            compatibilityDate: "2026-10-01",
            compatibilityFlags: ["nodejs_compat"],
            exports: {
              DeploymentWorkflow: {
                type: "workflow",
                name: "production-proof",
              },
              BuildRunner: { type: "durable-object", storage: "sqlite" },
              MigrationRunner: { type: "durable-object", storage: "sqlite" },
            },
            manifest: {
              mainModule: "index.js",
              modules: { "index.js": { type: "esm", contents: workerSource } },
            },
            env: {
              VIBEEASY_ENVIRONMENT: { type: "text", value: "test" },
              CLOUDFLARE_ACCOUNT_ID: { type: "text", value: "1".repeat(32) },
              ...(databaseRequired
                ? {
                    PRODUCTION_D1_API_TOKEN: {
                      type: "text" as const,
                      value: "fixture-only",
                    },
                  }
                : {}),
              ...(publication
                ? {
                    PRODUCTION_WFP_API_TOKEN: {
                      type: "text" as const,
                      value: "fixture-only-wfp",
                    },
                    VIBEEASY_DISPATCH_NAMESPACE: {
                      type: "text" as const,
                      value: "e2e-workflow-publication",
                    },
                  }
                : {}),
              DEPLOYMENT_ARTIFACTS: {
                type: "r2",
                name: "owned-workflow-artifacts",
              },
              HYPERDRIVE: {
                type: "hyperdrive",
                id: "1".repeat(32),
                dev: { connectionString: inject("databaseUrl") },
              },
              RELEASE: {
                type: "workflow",
                name: "production-proof",
                worker: "production-proof",
                exportName: "DeploymentWorkflow",
              },
              DEPLOYMENT_BUILD_RUNNER: {
                type: "durable-object",
                worker: "production-proof",
                exportName: "BuildRunner",
              },
              PRODUCTION_MIGRATION_RUNNER: {
                type: "durable-object",
                worker: "production-proof",
                exportName: "MigrationRunner",
              },
              EFFECTS: {
                type: "fetcher",
                handler: async (request) => {
                  const path = new URL(request.url).pathname;
                  if (path === "/build") {
                    calls.push("build");
                    return MiniflareResponse.json(
                      databaseRequired ? files : [],
                    );
                  }
                  if (path === "/read") return MiniflareResponse.json(files);
                  if (path === "/before-admission") {
                    if (denyAdmission) {
                      denyAdmission = false;
                      return new MiniflareResponse(null, { status: 503 });
                    }
                    return new MiniflareResponse(null, { status: 200 });
                  }
                  expect(path.split("/")[2]).toBe(database?.uuid);
                  if (path.startsWith("/ledger/"))
                    return ledgerUnavailable
                      ? new MiniflareResponse(null, { status: 503 })
                      : MiniflareResponse.json(ledger);
                  if (!path.startsWith("/apply/"))
                    throw new Error("Unexpected fixture effect");
                  calls.push("apply");
                  if (fault === "supersede-migration")
                    await f.db
                      .update(schema.projects)
                      .set({ desiredDeploymentId: null })
                      .where(eq(schema.projects.id, f.projectId));
                  if (fault === "cancel-migration")
                    await f.db
                      .update(schema.deployments)
                      .set({ cancelRequestedAt: new Date() })
                      .where(eq(schema.deployments.id, f.deploymentId));
                  ledger =
                    fault === "partial"
                      ? files.slice(0, 1).map((file) => file.name)
                      : files.map((file) => file.name);
                  if (fault === "admitted") ledgerUnavailable = true;
                  return new MiniflareResponse(null, {
                    status:
                      fault === "admitted" || fault === "partial" ? 503 : 200,
                  });
                },
              },
            },
          },
          dev: {
            outboundService: {
              type: "fetcher",
              handler: async (request) => {
                const url = new URL(request.url);
                expect(url.hostname).toBe("api.cloudflare.com");
                if (
                  publication &&
                  url.pathname.includes("/workers/dispatch/")
                ) {
                  const name = url.pathname
                    .split("/scripts/")[1]
                    ?.split("/")[0];
                  if (url.pathname.endsWith("/assets-upload-session")) {
                    calls.push("asset-session");
                    expect(request.method).toBe("POST");
                    return envelope({ jwt: "fixture-completion", buckets: [] });
                  }
                  if (request.method === "PUT") {
                    calls.push("upload");
                    const form = await request.formData();
                    const metadataPart = form.get("metadata"),
                      module = form.get("index.js");
                    if (
                      !metadataPart ||
                      typeof metadataPart === "string" ||
                      !module ||
                      typeof module === "string"
                    )
                      throw new Error("Missing publication parts");
                    const metadata = JSON.parse(await metadataPart.text()) as {
                      tags: string[];
                      bindings: unknown[];
                    };
                    expect(metadata.bindings).toEqual([
                      ...(databaseRequired
                        ? [
                            {
                              name: "DB",
                              type: "d1",
                              database_id: database?.uuid,
                            },
                          ]
                        : []),
                      { name: "ASSETS", type: "assets" },
                    ]);
                    uploaded = { metadata, source: await module.text() };
                    return publication === "lost"
                      ? new MiniflareResponse(null, { status: 503 })
                      : envelope({});
                  }
                  if (url.pathname.endsWith("/settings"))
                    return envelope({
                      compatibility_date: "2026-10-01",
                      compatibility_flags: [],
                      bindings: uploaded?.metadata.bindings,
                    });
                  if (url.pathname.endsWith("/content")) {
                    const form = new FormData();
                    form.set("index.js", uploaded?.source ?? "");
                    const encoded = new Response(form);
                    encoded.headers.set("cf-entrypoint", "index.js");
                    return new MiniflareResponse(await encoded.arrayBuffer(), {
                      headers: Object.fromEntries(encoded.headers.entries()),
                    });
                  }
                  return envelope({
                    dispatch_namespace: "e2e-workflow-publication",
                    script: uploaded
                      ? {
                          id: name,
                          tag: "fixture-script-tag",
                          etag: "fixture-script-etag",
                          has_assets: true,
                          has_modules: true,
                          tags: uploaded.metadata.tags,
                        }
                      : null,
                  });
                }
                expect(url.pathname).toContain(
                  `/accounts/${"1".repeat(32)}/d1/database`,
                );
                if (request.method === "POST") {
                  calls.push("create");
                  const input = (await request.json()) as { name: string };
                  database = {
                    uuid: newUuidV7(),
                    name: input.name,
                    jurisdiction: "",
                    read_replication: { mode: "disabled" },
                    version: "production",
                  };
                  if (fault === "supersede")
                    await f.db
                      .update(schema.projects)
                      .set({ desiredDeploymentId: null })
                      .where(eq(schema.projects.id, f.projectId));
                  if (fault === "cancel")
                    await f.db
                      .update(schema.deployments)
                      .set({ cancelRequestedAt: new Date() })
                      .where(eq(schema.deployments.id, f.deploymentId));
                  if (fault === "database") {
                    unknownDatabase = true;
                    return new MiniflareResponse(null, { status: 503 });
                  }
                  return envelope(database);
                }
                expect(request.method).toBe("GET");
                if (unknownDatabase)
                  return new MiniflareResponse(null, { status: 503 });
                if (url.searchParams.has("name"))
                  return envelope(
                    database
                      ? [{ uuid: database.uuid, name: database.name }]
                      : [],
                  );
                expect(url.pathname.endsWith(`/${database?.uuid}`)).toBe(true);
                return envelope(database);
              },
            },
          },
        },
      ],
    });
    const bindings = await worker.getBindings<{
      RELEASE: Workflow<WorkflowOperation>;
    }>("production-proof");
    const control = new WorkflowControl(bindings.RELEASE, "deployment");
    const start = await control.start({
      operationId: f.deploymentId,
      version: 1,
    });
    instance = await bindings.RELEASE.get(start.instanceId);
    return {
      ...f,
      control,
      instance,
      calls,
      settleObservation: () => {
        unknownDatabase = false;
        ledgerUnavailable = false;
      },
      steps: () =>
        f.db
          .select()
          .from(schema.deploymentSteps)
          .where(eq(schema.deploymentSteps.deploymentId, f.deploymentId)),
      product: async () =>
        (
          await f.db
            .select()
            .from(schema.deployments)
            .where(eq(schema.deployments.id, f.deploymentId))
        )[0],
      cleanup: async () => {
        try {
          await instance?.delete();
        } finally {
          try {
            await worker?.dispose();
          } finally {
            await f.db
              .delete(schema.deploymentCandidates)
              .where(
                eq(schema.deploymentCandidates.deploymentId, f.deploymentId),
              );
            await f.cleanup();
          }
        }
      },
    };
  } catch (error) {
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
      await f.cleanup();
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError);
    }
    if (cleanupErrors.length)
      throw new AggregateError(
        [error, ...cleanupErrors],
        "Production Workflow setup and cleanup failed",
      );
    throw error;
  }
}

it("canonical Workflow composes build/database/migrate and fails closed without publication configuration", async () => {
  const f = await setup();
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect(f.calls).toEqual(["build", "create", "apply"]);
    expect(await f.run()).toMatchObject({ status: "ready" });
    const steps = await f.steps();
    for (const key of ["build", "database", "migrate"])
      expect(steps.find((row) => row.key === key)).toMatchObject({
        status: "succeeded",
        attempt: 1,
      });
    expect(steps.find((row) => row.key === "publish")).toMatchObject({
      status: "failed",
      retrySafe: false,
    });
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBeNull();
    await f.instance.restart();
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect(f.calls).toEqual(["build", "create", "apply"]);
  } finally {
    await f.cleanup();
  }
});

it.each(["database", "admitted"] as const)(
  "named Workflow restart reconciles lost %s outcome without another effect",
  async (fault) => {
    const f = await setup(fault);
    try {
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      expect((await f.product())?.status).toBe("reconciling");
      f.settleObservation();
      await f.control.restartFrom(f.deploymentId, {
        name: fault === "database" ? "database" : "migrate",
      });
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      expect(await f.run()).toMatchObject({ status: "ready" });
      expect(
        (await f.steps()).find((row) => row.key === "migrate")?.status,
      ).toBe("succeeded");
      expect(f.calls).toEqual(["build", "create", "apply"]);
    } finally {
      await f.cleanup();
    }
  },
);

it("pre-admission failure needs inspection before a named retry can admit migration", async () => {
  const f = await setup("unadmitted");
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect(f.calls).toEqual(["build", "create"]);
    await f.control.restartFrom(f.deploymentId, { name: "migrate" });
    await expect
      .poll(
        async () =>
          (await f.steps()).find((row) => row.key === "migrate")?.retrySafe,
      )
      .toBe(true);
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await f.control.restartFrom(f.deploymentId, { name: "migrate" });
    await expect
      .poll(
        async () =>
          (await f.steps()).find((row) => row.key === "migrate")?.status,
      )
      .toBe("succeeded");
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect(f.calls).toEqual(["build", "create", "apply"]);
  } finally {
    await f.cleanup();
  }
});

it("admitted incomplete ledger keeps Workflow reconciling across restart without SQL replay", async () => {
  const f = await setup("partial");
  try {
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    await f.control.restartFrom(f.deploymentId, { name: "migrate" });
    await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
    expect((await f.product())?.status).toBe("reconciling");
    expect(f.calls).toEqual(["build", "create", "apply"]);
    expect(
      (await f.steps()).find((row) => row.key === "migrate")?.retrySafe,
    ).toBe(false);
  } finally {
    await f.cleanup();
  }
});

it.each(["supersede", "cancel"] as const)(
  "%s during database execution settles exact claim but prevents migration",
  async (fault) => {
    const f = await setup(fault);
    try {
      await expect
        .poll(() => f.control.status(f.deploymentId))
        .toBe("complete");
      expect((await f.product())?.status).toBe(
        fault === "cancel" ? "cancelled" : "superseded",
      );
      expect(f.calls).toEqual(["build", "create"]);
      expect(
        (await f.steps()).find((row) => row.key === "migrate")?.status,
      ).toBe("pending");
    } finally {
      await f.cleanup();
    }
  },
);

it.each(["supersede-migration", "cancel-migration"] as const)(
  "%s during admitted SQL records readiness but prevents publication",
  async (fault) => {
    const f = await setup(fault);
    try {
      await expect
        .poll(() => f.control.status(f.deploymentId))
        .toBe("complete");
      expect((await f.product())?.status).toBe(
        fault === "cancel-migration" ? "cancelled" : "superseded",
      );
      expect(await f.run()).toMatchObject({ status: "ready" });
      expect(f.calls).toEqual(["build", "create", "apply"]);
      expect(
        (await f.steps()).find((row) => row.key === "publish")?.status,
      ).toBe("pending");
    } finally {
      await f.cleanup();
    }
  },
);

it.each(["success", "lost"] as const)(
  "canonical Workflow publication %s verifies R2/artifact/DB, never activates and never repeats PUT",
  async (publication) => {
    const f = await setup(undefined, publication);
    try {
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      expect(f.calls).toEqual([
        "build",
        "create",
        "apply",
        "asset-session",
        "upload",
      ]);
      expect(
        (await f.steps()).find((step) => step.key === "publish")?.status,
      ).toBe(publication === "lost" ? "reconciling" : "succeeded");
      await f.instance.restart();
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      expect(
        (await f.steps()).find((step) => step.key === "publish")?.status,
      ).toBe("succeeded");
      expect(f.calls.filter((call) => call === "upload")).toHaveLength(1);
      const [candidate] = await f.db
        .select()
        .from(schema.deploymentCandidates)
        .where(eq(schema.deploymentCandidates.deploymentId, f.deploymentId));
      expect(candidate?.readyAt).not.toBeNull();
      expect(candidate?.databaseId).toBe((await f.run())?.providerId);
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

it.each(["success", "lost"] as const)(
  "source-only Workflow publication %s runs with no D1 token or migration admission",
  async (publication) => {
    const f = await setup(undefined, publication, false);
    try {
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      expect(f.calls).toEqual(["build", "asset-session", "upload"]);
      for (const key of ["database", "migrate"])
        expect((await f.steps()).find((s) => s.key === key)).toMatchObject({
          status: "skipped",
          attempt: 0,
          errorCode: null,
          startedAt: null,
        });
      await f.instance.restart();
      await expect.poll(() => f.control.status(f.deploymentId)).toBe("errored");
      await expect
        .poll(
          async () =>
            (await f.steps()).find((s) => s.key === "publish")?.status,
        )
        .toBe("succeeded");
      expect(f.calls).toEqual(["build", "asset-session", "upload"]);
      expect(
        await f.db
          .select()
          .from(schema.productionDatabases)
          .where(eq(schema.productionDatabases.projectId, f.projectId)),
      ).toEqual([]);
      expect(await f.run()).toBeUndefined();
      const [candidate] = await f.db
        .select()
        .from(schema.deploymentCandidates)
        .where(eq(schema.deploymentCandidates.deploymentId, f.deploymentId));
      expect(candidate).toMatchObject({
        databaseId: null,
        readyAt: expect.any(Date),
      });
    } finally {
      await f.cleanup();
    }
  },
);
