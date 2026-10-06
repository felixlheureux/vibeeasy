import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import {
  applyMigrations,
  inspectLedger,
} from "../../apps/platform/migration-tooling/runner.mjs";
import { CloudflareD1 } from "../../apps/platform/src/deployments/cloudflare-d1.js";
import { CloudflareProductionPublisher } from "../../apps/platform/src/deployments/cloudflare-publisher.js";
import { MIGRATION_LIMITS } from "../../apps/platform/src/deployments/migration-bundle.js";
import {
  publicationBytes,
  userWorkerCandidateName,
} from "../../apps/platform/src/deployments/publication.js";
import { DeploymentPublisher } from "../../apps/platform/src/deployments/publisher.js";
import { publicationFixture } from "../../apps/platform/tests/integration/support/publication-fixture.js";
import { d1ProviderTestConfig } from "../cloud/config.js";

// Disposable provider proof uses its own bounded requests; no product-timeout change.
const requestMs = 10_000;
it("publishes and reconciles a real inactive module+asset candidate after lost PUT response with exact D1 ownership", async () => {
  const config = d1ProviderTestConfig();
  const run = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  const namespace = `e2e-${run}-candidate`;
  const directory = await mkdtemp(join(tmpdir(), "vibeeasy-candidate-proof-"));
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}`;
  const receipts: {
    namespaceId?: string;
    database?: { id: string; name: string };
    attempted: string[];
    candidate?: { scriptName: string; tag: string; etag: string };
  } = { attempted: [] };
  const save = () =>
    writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({ accountId: config.accountId, namespace, ...receipts }),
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
      signal: AbortSignal.timeout(requestMs),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Candidate fixture HTTP ${response.status} ${method}`);
    }
    const data = JSON.parse(
      new TextDecoder().decode(
        await publicationBytes(
          response.body,
          256 * 1024,
          AbortSignal.timeout(requestMs),
        ),
      ),
    ) as {
      success: boolean;
      result: Record<string, unknown>;
    };
    if (!data.success) throw new Error("Candidate fixture provider rejection");
    return data.result;
  };
  const absent = async (path: string) => {
    const response = await fetch(`${base}${path}`, {
      headers: { Authorization: `Bearer ${config.apiToken}` },
      signal: AbortSignal.timeout(requestMs),
      redirect: "error",
    });
    if (path.includes("/scripts/") && response.status === 200) {
      const value = JSON.parse(
        new TextDecoder().decode(
          await publicationBytes(
            response.body,
            256 * 1024,
            AbortSignal.timeout(requestMs),
          ),
        ),
      ) as {
        success?: boolean;
        result?: { dispatch_namespace?: string; script?: unknown };
      };
      expect(value.success).toBe(true);
      expect(value.result?.dispatch_namespace).toBe(namespace);
      expect(value.result?.script).toBeNull();
    } else {
      await response.body?.cancel();
      expect(response.status).toBe(404);
    }
  };
  const failures: unknown[] = [];
  let f: Awaited<ReturnType<typeof publicationFixture>> | undefined;
  const d1 = new CloudflareD1(config);
  try {
    await request("/workers/dispatch/namespaces"); // permission preflight before mutation
    receipts.attempted.push("database");
    await save();
    receipts.database = await d1.create(
      `e2e-${run}-candidate-db`,
      AbortSignal.timeout(requestMs),
    );
    await save();
    f = await publicationFixture(inject("databaseUrl"), config.accountId);
    await f.db
      .update(schema.productionDatabases)
      .set({ providerId: receipts.database.id })
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    await f.db
      .update(schema.productionMigrationRuns)
      .set({ providerId: receipts.database.id })
      .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    const cli = new URL("../../node_modules/cf/bin/cf", import.meta.url)
      .pathname;
    const deadline = Date.now() + 30_000;
    const migrations = await f.migrationRead();
    await applyMigrations(
      cli,
      config,
      receipts.database.id,
      migrations,
      deadline,
    );
    expect(
      await inspectLedger(
        cli,
        config,
        receipts.database.id,
        MIGRATION_LIMITS.count,
        deadline,
      ),
    ).toEqual((await f.run())?.appliedNames);
    receipts.attempted.push("namespace");
    await save();
    const ns = await request(
      "/workers/dispatch/namespaces",
      "POST",
      JSON.stringify({ name: namespace }),
    );
    if (typeof ns.namespace_id !== "string")
      throw new Error("Namespace receipt missing");
    receipts.namespaceId = ns.namespace_id;
    await save();
    let puts = 0;
    const provider = new CloudflareProductionPublisher(
      { ...config, namespace },
      async (url, init) => {
        const response = await fetch(url, init);
        if (init?.method === "PUT") {
          puts++;
          if (response.ok) {
            await response.body?.cancel();
            throw new Error("synthetic_lost_put_response");
          }
        }
        return response;
      },
    );
    const publisher = new DeploymentPublisher(
      f.db,
      provider,
      {
        read: async () =>
          f?.payload ??
          (() => {
            throw new Error("Missing artifact");
          })(),
      },
      30_000,
    );
    let executeError: unknown;
    try {
      await publisher.execute(f.context);
    } catch (error) {
      executeError = error;
    }
    if (puts !== 1) throw executeError ?? new Error("PUT was not reached");
    expect(executeError).toBeDefined();
    expect(puts).toBe(1);
    const observed = await publisher.reconcile(f.context);
    if (observed !== "succeeded")
      throw new Error(`Candidate inspection ${observed}`);
    expect(await publisher.reconcile(f.context)).toBe("succeeded");
    expect(puts).toBe(1);
    const candidate = await f.candidate();
    if (
      !candidate?.providerTag ||
      !candidate.providerEtag ||
      !candidate.readyAt
    )
      throw new Error("Candidate proof missing");
    receipts.candidate = {
      scriptName: candidate.scriptName,
      tag: candidate.providerTag,
      etag: candidate.providerEtag,
    };
    await save();
    expect(candidate.scriptName).toBe(
      userWorkerCandidateName(f.projectId, f.deploymentId),
    );
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBeNull();
  } catch (error) {
    failures.push(error);
  } finally {
    const clean = async (action: () => Promise<void>) => {
      try {
        await action();
      } catch (error) {
        failures.push(error);
      }
    };
    if (receipts.namespaceId)
      await clean(async () => {
        expect(
          (await request(`/workers/dispatch/namespaces/${namespace}`))
            .namespace_id,
        ).toBe(receipts.namespaceId);
        if (receipts.candidate) {
          const path = `/workers/dispatch/namespaces/${namespace}/scripts/${receipts.candidate.scriptName}`;
          const detail = (await request(path)) as {
            script?: { tag?: string; etag?: string };
          };
          expect(detail.script?.tag).toBe(receipts.candidate.tag);
          expect(detail.script?.etag).toBe(receipts.candidate.etag);
          await request(path, "DELETE");
          await absent(path);
        }
        await request(`/workers/dispatch/namespaces/${namespace}`, "DELETE");
        await absent(`/workers/dispatch/namespaces/${namespace}`);
      });
    if (receipts.database)
      await clean(async () => {
        const database = receipts.database;
        if (!database) throw new Error("Missing database receipt");
        expect(
          (await d1.get(database.id, AbortSignal.timeout(requestMs)))?.name,
        ).toBe(database.name);
        await request(`/d1/database/${database.id}`, "DELETE");
        expect(
          await d1.get(database.id, AbortSignal.timeout(requestMs)),
        ).toBeNull();
      });
    if (
      (receipts.attempted.includes("database") && !receipts.database) ||
      (receipts.attempted.includes("namespace") && !receipts.namespaceId)
    )
      failures.push(
        new Error("Unresolved creation; ownership receipt retained"),
      );
    await clean(async () => {
      await f?.cleanup();
    });
    if (!failures.length) await rm(directory, { recursive: true });
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      `Candidate proof failed; private receipt: ${directory}`,
    );
});
