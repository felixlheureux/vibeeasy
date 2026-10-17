import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import {
  applyMigrations,
  inspectLedger,
  runOfficialCf,
} from "../../apps/platform/migration-tooling/runner.mts";
import { CloudflareD1 } from "../../apps/platform/src/deployments/cloudflare-d1.js";
import { MIGRATION_LIMITS } from "../../apps/platform/src/deployments/migration-bundle.js";
import {
  ProductionDatabaseService,
  productionD1Name,
  productionDatabaseFailure,
} from "../../apps/platform/src/deployments/production-database.js";
import { d1ProviderTestConfig } from "../cloud/config.js";

// Fixture-only network ceiling leaves time for receipt-owned cleanup inside 60s.
const fixtureRequestTimeoutMs = 10_000;

it("uses pinned official cf migrations on an owned disposable D1: replay, expansion, partial ledger and old schema compatibility", async () => {
  const config = d1ProviderTestConfig();
  const provider = new CloudflareD1(config);
  const name = `e2e-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}-migrations`;
  const directory = await mkdtemp(
    join(tmpdir(), "vibeeasy-d1-migration-proof-"),
  );
  const cli = new URL("../../node_modules/cf/bin/cf", import.meta.url).pathname;
  let id: string | undefined;
  const deadline = Date.now() + 45_000;
  const failures: unknown[] = [];
  try {
    await writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({
        accountId: config.accountId,
        name,
        createAttempted: true,
      }),
      { mode: 0o600 },
    );
    const created = await provider.create(
      name,
      AbortSignal.timeout(fixtureRequestTimeoutMs),
    );
    id = created.id;
    await writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({ accountId: config.accountId, name, id }),
      { mode: 0o600 },
    );
    const first = [
      {
        name: "0001_notes.sql",
        sql: "CREATE TABLE notes(id integer primary key, text text);",
      },
    ];
    expect(
      inspectLedger(cli, config, id, MIGRATION_LIMITS.count, deadline),
    ).toEqual([]);
    applyMigrations(cli, config, id, first, deadline);
    applyMigrations(cli, config, id, first, deadline);
    expect(
      inspectLedger(cli, config, id, MIGRATION_LIMITS.count, deadline),
    ).toEqual(["0001_notes.sql"]);
    const query = (sql: string) =>
      runOfficialCf(
        cli,
        config,
        id ?? "",
        () => ["d1", "query", id ?? "", "--sql", sql],
        deadline,
      );
    // A representative still-active candidate continues its original read/write contract.
    query(
      "INSERT INTO notes(id,text) VALUES(1,'production'); CREATE TABLE collision(id integer)",
    );
    const files = [
      ...first,
      {
        name: "0002_expand.sql",
        sql: "CREATE TABLE extra(id integer primary key, value text); CREATE INDEX extra_value ON extra(value);",
      },
      {
        name: "0003_collision.sql",
        sql: "CREATE TABLE collision(id integer);",
      },
    ];
    expect(() =>
      applyMigrations(cli, config, id ?? "", files, deadline),
    ).toThrow("migration_runner_rejected");
    expect(
      inspectLedger(cli, config, id, MIGRATION_LIMITS.count, deadline),
    ).toEqual(["0001_notes.sql", "0002_expand.sql"]);
    expect(query("SELECT id,text FROM notes")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ results: [{ id: 1, text: "production" }] }),
      ]),
    );
    expect(query("SELECT count(*) AS count FROM extra")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ results: [{ count: 0 }] }),
      ]),
    );
  } catch (error) {
    failures.push(error);
  } finally {
    try {
      if (!id)
        failures.push(
          new Error(
            "CLEANUP: unresolved migration fixture create; private receipt retained",
          ),
        );
      if (id) {
        expect(
          (await provider.get(id, AbortSignal.timeout(fixtureRequestTimeoutMs)))
            ?.name,
        ).toBe(name);
        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/d1/database/${id}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${config.apiToken}` },
            signal: AbortSignal.timeout(fixtureRequestTimeoutMs),
            redirect: "error",
          },
        );
        expect(response.ok).toBe(true);
        await response.body?.cancel();
        expect(
          await provider.get(id, AbortSignal.timeout(fixtureRequestTimeoutMs)),
        ).toBeNull();
        await rm(directory, { recursive: true });
      }
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      `Migration provider proof/owned cleanup failed; private receipt: ${directory}`,
    );
});

it("converges after an actual lost create response, proves exact/partial search and duplicate-name semantics, then deletes only the receipt-owned UUID", async () => {
  const config = d1ProviderTestConfig();
  const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
  const db = dbHandle.db;
  const concurrentDbHandle = await createConnectedDatabase(
    inject("databaseUrl"),
  );
  const concurrentDb = concurrentDbHandle.db;
  const workspaceId = newUuidV7();
  const projectId = parseProjectId(formatProjectId(newUuidV7()));
  const name = await productionD1Name(projectId, "test");
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/d1/database`;
  const owned = new Set<string>();
  let creates = 0;
  let synchronizeFirstLists = false;
  let firstLists = 0;
  let releaseFirstLists!: () => void;
  const bothListed = new Promise<void>((resolve) => {
    releaseFirstLists = resolve;
  });
  const receiptDirectory = await mkdtemp(
    join(tmpdir(), "vibeeasy-d1-provider-"),
  );
  const saveReceipt = () =>
    writeFile(
      join(receiptDirectory, "ownership.json"),
      JSON.stringify({
        projectId,
        accountId: config.accountId,
        name,
        providerIds: [...owned],
        createAttempted: creates > 0,
      }),
      { mode: 0o600 },
    );
  const request = async (path: string, method = "GET", payload?: unknown) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        "Content-Type": "application/json",
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(fixtureRequestTimeoutMs),
      redirect: "error",
    });
    const data = (await response.json()) as {
      success?: boolean;
      result?: unknown;
      errors?: { code?: number }[];
    };
    return { status: response.status, data };
  };
  const fetcher: typeof fetch = async (input, options) => {
    const signal = AbortSignal.any([
      AbortSignal.timeout(fixtureRequestTimeoutMs),
      ...(options?.signal ? [options.signal] : []),
    ]);
    signal.addEventListener("abort", releaseFirstLists, { once: true });
    try {
      if (options?.method === "POST") {
        creates++;
        // Private evidence outlives the disposable PostgreSQL fixture on failure.
        await saveReceipt();
      }
      const response = await fetch(input, { ...options, signal });
      if (
        synchronizeFirstLists &&
        firstLists < 2 &&
        options?.method === "GET" &&
        new URL(String(input)).searchParams.get("name") === name
      ) {
        const actual = (await response.clone().json()) as { result?: unknown };
        expect(actual.result).toEqual([]);
        if (++firstLists === 2) releaseFirstLists();
        await bothListed;
        signal.throwIfAborted();
      }
      if (options?.method === "POST") {
        // Private receipt owns cleanup even though the product response is lost.
        const receipt = (await response.json()) as {
          success?: boolean;
          result?: { uuid?: string; name?: string };
        };
        if (
          receipt.success &&
          receipt.result?.name === name &&
          receipt.result.uuid
        ) {
          owned.add(receipt.result.uuid);
          await saveReceipt();
          throw productionDatabaseFailure("outcome_unknown");
        }
        throw new Error(`PROVIDER: fixture create HTTP ${response.status}`);
      }
      return response;
    } catch (error) {
      releaseFirstLists();
      throw error;
    } finally {
      signal.removeEventListener("abort", releaseFirstLists);
    }
  };
  const cleanup = async () => {
    const [record] = await db
      .select()
      .from(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, projectId));
    if (
      record?.providerId &&
      record.accountId === config.accountId &&
      record.name === name
    )
      owned.add(record.providerId);
    await saveReceipt();
    if (creates > 0 && owned.size === 0)
      throw new Error(
        `CLEANUP: unresolved D1 create; private ownership evidence retained in ${receiptDirectory}`,
      );
    // Never discover cleanup identities by name, prefix or provider inventory.
    for (const id of owned) {
      const inspected = await new CloudflareD1(config).get(
        id,
        AbortSignal.timeout(
          DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
        ),
      );
      if (inspected?.id !== id || inspected.name !== name)
        throw new Error("CLEANUP: D1 receipt identity conflict");
      const deleted = await request(`/${id}`, "DELETE");
      expect(deleted.data.success).toBe(true);
      const absent = await request(`/${id}`);
      expect(absent.status).toBe(404);
      expect(absent.data.errors?.map((error) => error.code)).toContain(7404);
    }
    await db
      .delete(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, projectId));
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await rm(receiptDirectory, { recursive: true });
  };
  const failures: unknown[] = [];
  try {
    const provider = new CloudflareD1(config, fetcher);
    // Permission/read preflight before provider mutation.
    expect(
      await provider.list(
        name,
        AbortSignal.timeout(
          DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
        ),
      ),
    ).toEqual([]);
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "D1 provider fixture",
      slug: workspaceId,
    });
    await db.insert(schema.projects).values({
      databaseEnabled: true,
      id: projectId,
      workspaceId,
      name: "D1 fixture",
      slug: "d1",
    });
    const service = new ProductionDatabaseService(
      db,
      provider,
      "test",
      DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
    );
    const concurrentService = new ProductionDatabaseService(
      concurrentDb,
      provider,
      "test",
      DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
    );
    synchronizeFirstLists = true;
    const concurrent = await Promise.allSettled([
      service.ensure(projectId),
      concurrentService.ensure(projectId),
    ]);
    expect(concurrent.every((result) => result.status === "fulfilled")).toBe(
      true,
    );
    await service.ensure(projectId);
    expect(creates).toBe(2);
    expect(owned.size).toBe(1);
    const [claim] = await db
      .select()
      .from(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, projectId));
    if (!claim?.providerId)
      throw new Error("PROVIDER: missing persisted identity");
    expect(owned.has(claim.providerId)).toBe(true);

    const duplicate = await request("", "POST", {
      name,
      read_replication: { mode: "disabled" },
    });
    // Unexpected extra receipt remains fixture-owned and must still be cleaned.
    const extra = duplicate.data.result as
      | { uuid?: string; name?: string }
      | undefined;
    if (duplicate.data.success && extra?.uuid && extra.name === name)
      owned.add(extra.uuid);
    await saveReceipt();
    expect(duplicate.status).toBe(400);
    expect(duplicate.data.errors?.map((error) => error.code)).toContain(7502);
    const signal = () =>
      AbortSignal.timeout(
        DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
      );
    expect(await provider.list(name, signal())).toEqual([
      { id: claim.providerId, name },
    ]);
    expect(await provider.get(claim.providerId, signal())).toEqual({
      id: claim.providerId,
      name,
      jurisdiction: "none",
      readReplication: "disabled",
    });
    const partial = await request(`?name=${name.slice(0, -5)}&per_page=10`);
    expect(partial.status).toBe(200);
    expect(partial.data.result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uuid: claim.providerId, name }),
      ]),
    );
    const query = await request(`/${claim.providerId}/query`, "POST", {
      sql: "SELECT 1 AS value",
    });
    expect(query.status).toBe(200);
    expect(query.data.result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ results: [{ value: 1 }] }),
      ]),
    );
  } catch (error) {
    failures.push(error);
  } finally {
    try {
      await cleanup();
    } catch (error) {
      failures.push(error);
    }
    try {
      await Promise.all([dbHandle.close(), concurrentDbHandle.close()]);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      "D1 provider proof or owned cleanup failed",
    );
});
