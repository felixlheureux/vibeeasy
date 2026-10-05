import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import {
  applyMigrations,
  inspectLedger,
  runOfficialCf,
} from "../../apps/platform/migration-tooling/runner.mjs";
import { CloudflareD1 } from "../../apps/platform/src/deployments/cloudflare-d1.js";
import {
  cloudflareProductionUploadMetadata,
  verifyCloudflareProductionDatabaseBinding,
} from "../../apps/platform/src/deployments/cloudflare-production-bindings.js";
import { MIGRATION_LIMITS } from "../../apps/platform/src/deployments/migration-bundle.js";
import { productionD1Name } from "../../apps/platform/src/deployments/production-database.js";
import { ProductionDatabaseBindingResolver } from "../../apps/platform/src/deployments/production-database-binding.js";
import { fixture } from "../../apps/platform/tests/integration/support/production-migration-fixture.js";
import { d1ProviderTestConfig } from "../cloud/config.js";

// Fixture-only bounds; no product timeout or propagation sleep/retry.
const requestTimeoutMs = 10_000;
it("real WfP env.DB reads exact migrated production rows, replaces stale DB and preserves rows across code updates", async () => {
  const config = d1ProviderTestConfig();
  const token = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  const name = `e2e-${token}-binding`;
  const namespace = `e2e-${token}-namespace`;
  const dispatcher = `e2e-${token}-dispatcher`;
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}`;
  const namespacePath = `/workers/dispatch/namespaces/${namespace}`;
  const scriptPath = `${namespacePath}/scripts/candidate`;
  const dispatcherPath = `/workers/scripts/${dispatcher}`;
  const provider = new CloudflareD1(config);
  const directory = await mkdtemp(join(tmpdir(), "vibeeasy-binding-proof-"));
  const receipts: {
    databases: { id: string; name: string }[];
    namespaceId?: string;
    dispatcherUploaded?: boolean;
    attempted: string[];
  } = { databases: [], attempted: [] };
  const save = () =>
    writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({
        accountId: config.accountId,
        namespace,
        dispatcher,
        ...receipts,
      }),
      { mode: 0o600 },
    );
  const request = async (path: string, method = "GET", body?: BodyInit) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        ...(typeof body === "string"
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(body === undefined ? {} : { body }),
      signal: AbortSignal.timeout(requestTimeoutMs),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Provider fixture HTTP ${response.status}: ${method}`);
    }
    const data = (await response.json()) as {
      success: boolean;
      result: Record<string, unknown>;
    };
    if (!data.success) throw new Error("Provider fixture rejected request");
    return data.result;
  };
  const absent = async (path: string) => {
    const response = await fetch(`${base}${path}`, {
      headers: { Authorization: `Bearer ${config.apiToken}` },
      signal: AbortSignal.timeout(requestTimeoutMs),
      redirect: "error",
    });
    await response.body?.cancel();
    expect(response.status).toBe(404);
  };
  const upload = async (path: string, metadata: unknown, source: string) => {
    const form = new FormData();
    form.set(
      "metadata",
      new Blob([JSON.stringify(metadata)], { type: "application/json" }),
    );
    form.set(
      "worker.js",
      new Blob([source], { type: "application/javascript+module" }),
      "worker.js",
    );
    return request(path, "PUT", form);
  };
  const failures: unknown[] = [];
  let f: Awaited<ReturnType<typeof fixture>> | undefined;
  try {
    // Read/permission preflight before any cloud mutation.
    await request("/workers/dispatch/namespaces");
    const subdomain = (await request("/workers/subdomain")).subdomain;
    if (typeof subdomain !== "string" || !/^[a-z0-9-]+$/.test(subdomain))
      throw new Error("PREFLIGHT: account workers.dev subdomain required");
    f = await fixture(inject("databaseUrl"), { accountId: config.accountId });
    const projectId = parseProjectId(formatProjectId(f.projectId));
    const exactName = await productionD1Name(projectId, "test");
    for (const suffix of ["exact", "stale"]) {
      receipts.attempted.push(`database:${suffix}`);
      await save();
      const created = await provider.create(
        suffix === "exact" ? exactName : `${name}-${suffix}`,
        AbortSignal.timeout(requestTimeoutMs),
      );
      receipts.databases.push({ id: created.id, name: created.name });
      await save();
    }
    const exact = receipts.databases[0],
      stale = receipts.databases[1];
    if (!exact || !stale) throw new Error("Missing owned databases");
    await f.db
      .update(schema.productionDatabases)
      .set({ providerId: exact.id })
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    const cli = new URL("../../node_modules/cf/bin/cf", import.meta.url)
      .pathname;
    const deadline = Date.now() + 30_000;
    f.inspect.mockImplementation(async () =>
      inspectLedger(cli, config, exact.id, MIGRATION_LIMITS.count, deadline),
    );
    f.apply.mockImplementation(async (id, bundle) =>
      applyMigrations(cli, config, id, bundle.files, deadline),
    );
    await f.service().migrate(f.deploymentId);
    runOfficialCf(
      cli,
      config,
      exact.id,
      () => [
        "d1",
        "query",
        exact.id,
        "--sql",
        "INSERT INTO notes(id,text) VALUES(1,'production')",
      ],
      deadline,
    );
    const run = await f.run();
    if (!run) throw new Error("Missing migration readiness");
    const cap = await new ProductionDatabaseBindingResolver(
      f.db,
      config.accountId,
    ).resolve(
      parseProjectId(formatProjectId(f.projectId)),
      f.deploymentId,
      run.manifestSha256,
    );
    receipts.attempted.push("namespace");
    await save();
    const ns = await request(
      "/workers/dispatch/namespaces",
      "POST",
      JSON.stringify({ name: namespace }),
    );
    if (typeof ns.namespace_id !== "string")
      throw new Error("Missing namespace receipt");
    receipts.namespaceId = ns.namespace_id;
    await save();
    const metadata = {
      main_module: "worker.js",
      compatibility_date: "2026-10-01",
    };
    const source = `export default {async fetch(request, env) { if(request.headers.get('x-fixture-ready') === '${token}') return new Response(null, {headers: {'x-fixture-user': '${token}'}}); return Response.json(await env.DB.prepare('SELECT id,text FROM notes').all()); }}`;
    await upload(
      scriptPath,
      {
        ...metadata,
        bindings: [{ type: "d1", name: "DB", database_id: stale.id }],
        keep_bindings: [],
      },
      source,
    );
    expect(() =>
      verifyCloudflareProductionDatabaseBinding(cap, config.accountId, {
        bindings: [{ type: "d1", name: "DB", database_id: stale.id }],
      }),
    ).toThrow();
    const intended = cloudflareProductionUploadMetadata(
      cap,
      config.accountId,
      metadata,
    );
    await upload(scriptPath, intended, source);
    verifyCloudflareProductionDatabaseBinding(
      cap,
      config.accountId,
      await request(`${scriptPath}/settings`),
    );
    await absent(`${dispatcherPath}/settings`);
    receipts.attempted.push("dispatcher");
    await save();
    await upload(
      dispatcherPath,
      {
        ...metadata,
        bindings: [{ type: "dispatch_namespace", name: "DISPATCH", namespace }],
        keep_bindings: [],
      },
      `export default {async fetch(request, env) {if(new URL(request.url).pathname === '/ready') return new Response('${token}'); const response = await env.DISPATCH.get(new URL(request.url).pathname === '/next' ? 'candidate-next' : 'candidate').fetch(request); const headers = new Headers(response.headers); headers.set('x-fixture-dispatch', '${token}'); return new Response(response.body, {status: response.status, headers}); }}`,
    );
    receipts.dispatcherUploaded = true;
    await save();
    await request(
      `${dispatcherPath}/subdomain`,
      "POST",
      JSON.stringify({ enabled: true }),
    );
    expect((await request(`${dispatcherPath}/subdomain`)).enabled).toBe(true);
    const query = async (path = "/") => {
      const target = `https://${dispatcher}.${subdomain}.workers.dev${path}`;
      // A marked GET observes exact ingress + dispatch + candidate readiness.
      // It executes no SQL. The later unmarked DB assertion is a single GET.
      await expect
        .poll(
          async () => {
            const response = await fetch(target, {
              headers: { "x-fixture-ready": token },
              signal: AbortSignal.timeout(requestTimeoutMs),
              redirect: "error",
            });
            await response.body?.cancel();
            return (
              response.status === 200 &&
              response.headers.get("x-fixture-dispatch") === token &&
              response.headers.get("x-fixture-user") === token
            );
          },
          { timeout: requestTimeoutMs },
        )
        .toBe(true);
      const response = await fetch(target, {
        signal: AbortSignal.timeout(requestTimeoutMs),
        redirect: "error",
      });
      if (response.status !== 200) {
        const reader = response.body?.getReader();
        const first = await reader?.read();
        await reader?.cancel();
        reader?.releaseLock();
        const text = new TextDecoder().decode(first?.value?.subarray(0, 2048));
        await writeFile(join(directory, "http-failure.txt"), text, {
          mode: 0o600,
        });
        const detail = {
          phase: "env_db_query",
          path,
          title: text.match(/<title>([^<]*)<\/title>/i)?.[1],
          server: response.headers.get("server"),
          colo: response.headers.get("cf-ray")?.split("-").at(-1),
          status: response.status,
          dispatcherReached:
            response.headers.get("x-fixture-dispatch") === token,
          contentType: response.headers.get("content-type"),
          cacheStatus: response.headers.get("cf-cache-status"),
        };
        throw new Error(JSON.stringify(detail));
      }
      expect(response.headers.get("x-fixture-dispatch")).toBe(token);
      expect(await response.json()).toMatchObject({
        success: true,
        results: [{ id: 1, text: "production" }],
      });
    };
    await query();
    const nextDeploymentId = newUuidV7();
    const nextCheckpointId = newUuidV7();
    const [priorCheckpoint] = await f.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (!priorCheckpoint) throw new Error("Missing checkpoint fixture");
    await f.db.insert(schema.developmentCheckpoints).values({
      ...priorCheckpoint,
      id: nextCheckpointId,
      sequence: priorCheckpoint.sequence + 1,
    });
    await f.db.insert(schema.deployments).values({
      id: nextDeploymentId,
      projectId: f.projectId,
      sourceCheckpointId: nextCheckpointId,
      sourceSha: "a".repeat(40),
    });
    await f.service().migrate(nextDeploymentId);
    const nextCap = await new ProductionDatabaseBindingResolver(
      f.db,
      config.accountId,
    ).resolve(projectId, nextDeploymentId, run.manifestSha256);
    expect(nextCap.resourceId).toBe(cap.resourceId);
    const nextPath = `${namespacePath}/scripts/candidate-next`;
    await upload(
      nextPath,
      cloudflareProductionUploadMetadata(nextCap, config.accountId, metadata),
      `${source}\n// second release`,
    );
    verifyCloudflareProductionDatabaseBinding(
      nextCap,
      config.accountId,
      await request(`${nextPath}/settings`),
    );
    await query("/next");
    await query();
  } catch (error) {
    failures.push(error);
  } finally {
    try {
      const clean = async (action: () => Promise<void>) => {
        try {
          await action();
        } catch (error) {
          failures.push(error);
        }
      };
      if (receipts.dispatcherUploaded)
        await clean(async () => {
          await request(dispatcherPath, "DELETE");
          await absent(`${dispatcherPath}/settings`);
        });
      if (receipts.namespaceId)
        await clean(async () => {
          expect((await request(namespacePath)).namespace_id).toBe(
            receipts.namespaceId,
          );
          await request(namespacePath, "DELETE");
          await absent(namespacePath);
        });
      for (const database of receipts.databases)
        await clean(async () => {
          expect(
            (
              await provider.get(
                database.id,
                AbortSignal.timeout(requestTimeoutMs),
              )
            )?.name,
          ).toBe(database.name);
          await request(`/d1/database/${database.id}`, "DELETE");
          expect(
            await provider.get(
              database.id,
              AbortSignal.timeout(requestTimeoutMs),
            ),
          ).toBeNull();
        });
      if (
        receipts.attempted.filter((value) => value.startsWith("database:"))
          .length !== receipts.databases.length ||
        (receipts.attempted.includes("namespace") && !receipts.namespaceId) ||
        (receipts.attempted.includes("dispatcher") &&
          !receipts.dispatcherUploaded)
      )
        failures.push(
          new Error("Unresolved creation; private receipt retained"),
        );
    } catch (error) {
      failures.push(error);
    }
    try {
      await f?.cleanup();
    } catch (error) {
      failures.push(error);
    }
    if (!failures.length) await rm(directory, { recursive: true });
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      `Binding proof/cleanup failed; private receipt: ${directory}`,
    );
});
