import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  type ProjectInternalId,
  parseProjectId,
} from "@vibeeasy/contracts";
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  type Database,
  schema,
} from "@vibeeasy/db";
import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, inject, it, vi } from "vitest";
import {
  type ProductionDatabaseObservation,
  type ProductionDatabaseProvider,
  ProductionDatabaseService,
  productionD1Name,
  productionDatabaseFailure,
} from "../../src/deployments/production-database.js";
import { publicError } from "../../src/errors.js";

/** Fault injection at the owned provider port; real provider semantics have a separate explicit proof. */
class Provider implements ProductionDatabaseProvider {
  accountId = "1".repeat(32);
  rows: ProductionDatabaseObservation[] = [];
  list = vi.fn(async (_name: string) => this.rows);
  get = vi.fn(
    async (id: string) => this.rows.find((row) => row.id === id) ?? null,
  );
  create = vi.fn(async (name: string) => {
    if (this.rows.some((row) => row.name === name))
      throw productionDatabaseFailure("http_400");
    const row = {
      id: crypto.randomUUID(),
      name,
      jurisdiction: "none",
      readReplication: "disabled",
    };
    this.rows.push(row);
    return row;
  });
}

describe("production database claims with real PostgreSQL", () => {
  const fixtures: {
    db: Database;
    handles: ConnectedDatabaseHandle[];
    dbHandle: ConnectedDatabaseHandle;
    workspaceId: string;
    projectId: ProjectInternalId;
  }[] = [];
  async function fixture() {
    const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
    const db = dbHandle.db;
    const workspaceId = newUuidV7();
    const projectId = parseProjectId(formatProjectId(newUuidV7()));
    const f = {
      db,
      dbHandle,
      handles: [] as ConnectedDatabaseHandle[],
      workspaceId,
      projectId,
    };
    fixtures.push(f);
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "D1 fixture", slug: workspaceId });
    await db.insert(schema.projects).values({
      databaseEnabled: true,
      id: projectId,
      workspaceId,
      name: "D1 fixture",
      slug: "d1",
    });
    const provider = new Provider();
    const service = async (boundary: ProductionDatabaseProvider = provider) => {
      const clientHandle = await createConnectedDatabase(inject("databaseUrl"));
      const client = clientHandle.db;
      f.handles.push(clientHandle);
      return new ProductionDatabaseService(
        client,
        boundary,
        "test",
        DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
      );
    };
    const claim = async () =>
      (
        await db
          .select()
          .from(schema.productionDatabases)
          .where(eq(schema.productionDatabases.projectId, projectId))
      )[0];
    return { ...f, provider, service, claim };
  }
  afterEach(async () => {
    for (const f of fixtures.splice(0)) {
      try {
        await f.db
          .delete(schema.productionDatabases)
          .where(eq(schema.productionDatabases.projectId, f.projectId));
        await f.db
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, f.workspaceId));
      } finally {
        await Promise.all(
          [...f.handles, f.dbHandle].map((handle) => handle.close()),
        );
      }
    }
  });

  it("inspection never creates a claim or POSTs when create truth is absent or unknown", async () => {
    const f = await fixture();
    expect(await (await f.service()).inspect(f.projectId)).toBe("unknown");
    expect(await f.claim()).toBeUndefined();
    expect(f.provider.list).not.toHaveBeenCalled();
    f.provider.create.mockRejectedValueOnce(
      productionDatabaseFailure("outcome_unknown"),
    );
    await expect((await f.service()).ensure(f.projectId)).rejects.toMatchObject(
      {
        code: "deployment.failed",
      },
    );
    f.provider.create.mockClear();
    expect(await (await f.service()).inspect(f.projectId)).toBe("unknown");
    expect(f.provider.create).not.toHaveBeenCalled();
    expect(await f.claim()).toMatchObject({ providerId: null, readyAt: null });
  });

  it("inspection validates a ready UUID without name search or create", async () => {
    const f = await fixture();
    await (await f.service()).ensure(f.projectId);
    const readyAt = (await f.claim())?.readyAt;
    f.provider.create.mockClear();
    f.provider.list.mockClear();
    expect(await (await f.service()).inspect(f.projectId)).toBe("succeeded");
    expect(f.provider.create).not.toHaveBeenCalled();
    expect(f.provider.list).not.toHaveBeenCalled();
    expect((await f.claim())?.readyAt).toEqual(readyAt);
    f.provider.rows = [];
    await expect(
      (await f.service()).inspect(f.projectId),
    ).rejects.toMatchObject({
      code: "deployment.failed",
    });
    expect(f.provider.create).not.toHaveBeenCalled();
  });

  it("commits one deterministic claim before concurrent provider work and converges on one UUID", async () => {
    const f = await fixture();
    let release!: () => void;
    const bothListed = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    f.provider.list.mockImplementation(async () => {
      calls++;
      if (calls <= 2)
        expect(await f.claim()).toMatchObject({
          providerId: null,
          name: await productionD1Name(f.projectId, "test"),
        });
      if (calls === 2) release();
      if (calls <= 2) {
        await bothListed;
        return [];
      }
      return f.provider.rows;
    });
    const results = await Promise.all([
      (await f.service()).ensure(f.projectId),
      (await f.service()).ensure(f.projectId),
    ]);
    expect(results).toEqual([
      { projectId: f.projectId },
      { projectId: f.projectId },
    ]);
    expect(f.provider.rows).toHaveLength(1);
    expect(await f.claim()).toMatchObject({
      providerId: f.provider.rows[0]?.id,
    });
    const readyAt = (await f.claim())?.readyAt;
    f.provider.list.mockClear();
    f.provider.create.mockClear();
    await (await f.service()).ensure(f.projectId);
    expect(f.provider.list).not.toHaveBeenCalled();
    expect(f.provider.create).not.toHaveBeenCalled();
    expect((await f.claim())?.readyAt).toEqual(readyAt);
  });

  it("reconciles create-response loss and a later retry without another POST", async () => {
    const f = await fixture();
    f.provider.create.mockImplementationOnce(async (name) => {
      const row = {
        id: crypto.randomUUID(),
        name,
        jurisdiction: "none",
        readReplication: "disabled",
      };
      f.provider.rows.push(row);
      throw productionDatabaseFailure("outcome_unknown");
    });
    await (await f.service()).ensure(f.projectId);
    await (await f.service()).ensure(f.projectId);
    expect(f.provider.create).toHaveBeenCalledTimes(1);
    expect((await f.claim())?.providerId).toBe(f.provider.rows[0]?.id);
  });

  it("recovers from a real local persistence failure through the same exact name", async () => {
    const f = await fixture();
    const trigger = `d1_fail_${f.projectId.replaceAll("-", "")}`;
    await f.db.execute(
      sql.raw(
        `CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.project_id = '${f.projectId}'::uuid THEN RAISE EXCEPTION 'fixture persistence failure'; END IF; RETURN NEW; END $$`,
      ),
    );
    try {
      await f.db.execute(
        sql.raw(
          `CREATE TRIGGER ${trigger} BEFORE UPDATE ON production_databases FOR EACH ROW EXECUTE FUNCTION ${trigger}()`,
        ),
      );
      const failure = await (await f.service())
        .ensure(f.projectId)
        .catch((error) => error);
      expect(failure).toMatchObject({ code: "deployment.failed" });
      expect(String(failure.cause)).toContain("persistence_unknown");
      expect(String(failure.cause)).not.toContain(f.provider.accountId);
      expect(await f.claim()).toMatchObject({
        providerId: null,
        readyAt: null,
      });
      expect(f.provider.rows).toHaveLength(1);
    } finally {
      await f.db.execute(
        sql.raw(`DROP TRIGGER IF EXISTS ${trigger} ON production_databases`),
      );
      await f.db.execute(sql.raw(`DROP FUNCTION ${trigger}()`));
    }
    expect(await (await f.service()).inspect(f.projectId)).toBe("succeeded");
    expect(f.provider.create).toHaveBeenCalledTimes(1);
    expect((await f.claim())?.providerId).toBe(f.provider.rows[0]?.id);
  });

  it.each(["multiple", "name", "configuration", "identity"])(
    "fails closed on %s reconciliation conflicts",
    async (kind) => {
      const f = await fixture();
      const row = {
        id: crypto.randomUUID(),
        name: await productionD1Name(f.projectId, "test"),
        jurisdiction: "none",
        readReplication: "disabled",
      };
      f.provider.rows.push(row);
      if (kind === "multiple")
        f.provider.rows.push({ ...row, id: crypto.randomUUID() });
      if (kind === "name")
        f.provider.get.mockResolvedValueOnce({
          ...row,
          name: `${row.name}-other`,
        });
      if (kind === "configuration") row.readReplication = "auto";
      if (kind === "identity")
        f.provider.get.mockResolvedValueOnce({
          ...row,
          id: crypto.randomUUID(),
        });
      await expect(
        (await f.service()).ensure(f.projectId),
      ).rejects.toMatchObject({
        code: "deployment.failed",
      });
      expect(f.provider.create).not.toHaveBeenCalled();
      expect(await f.claim()).toMatchObject({ providerId: null });
      if (kind === "name" || kind === "identity")
        f.provider.get.mockResolvedValueOnce({ ...row, name: "wrong" });
      await expect(
        (await f.service()).inspect(f.projectId),
      ).rejects.toMatchObject({
        code: "deployment.failed",
      });
      expect(f.provider.create).not.toHaveBeenCalled();
    },
  );

  it("does not adopt a merely similar name", async () => {
    const f = await fixture();
    f.provider.rows.push({
      id: crypto.randomUUID(),
      name: `${await productionD1Name(f.projectId, "test")}-other`,
      jurisdiction: "none",
      readReplication: "disabled",
    });
    await (await f.service()).ensure(f.projectId);
    expect((await f.claim())?.providerId).toBe(f.provider.rows[1]?.id);
  });

  it.each(["missing", "configuration", "name"])(
    "never replaces a recorded UUID after %s drift",
    async (kind) => {
      const f = await fixture();
      await (await f.service()).ensure(f.projectId);
      const original = (await f.claim())?.providerId;
      f.provider.list.mockClear();
      const row = f.provider.rows[0];
      if (!row) throw new Error("Missing fixture provider row");
      if (kind === "missing") f.provider.rows = [];
      if (kind === "configuration") row.jurisdiction = "eu";
      if (kind === "name") row.name = "other";
      await expect(
        (await f.service()).ensure(f.projectId),
      ).rejects.toMatchObject({
        code: "deployment.failed",
      });
      expect(f.provider.list).not.toHaveBeenCalled();
      expect(f.provider.create).toHaveBeenCalledTimes(1);
      expect((await f.claim())?.providerId).toBe(original);
    },
  );

  it("keeps unresolved create intent and reconciles before retrying", async () => {
    const f = await fixture();
    f.provider.create.mockRejectedValueOnce(
      productionDatabaseFailure("outcome_unknown"),
    );
    await expect((await f.service()).ensure(f.projectId)).rejects.toMatchObject(
      {
        code: "deployment.failed",
      },
    );
    expect(f.provider.create).toHaveBeenCalledTimes(1);
    expect(await f.claim()).toMatchObject({ providerId: null });
    await (await f.service()).ensure(f.projectId);
    expect(f.provider.create).toHaveBeenCalledTimes(2);
    expect(f.provider.list).toHaveBeenCalledTimes(3);
  });

  it.each(["http_400", "http_401"])(
    "retains the claim after definitive %s create rejection",
    async (reason) => {
      const f = await fixture();
      f.provider.create.mockRejectedValueOnce(
        productionDatabaseFailure(reason),
      );
      await expect(
        (await f.service()).ensure(f.projectId),
      ).rejects.toMatchObject({
        code: "deployment.failed",
      });
      expect(await f.claim()).toMatchObject({
        providerId: null,
        readyAt: null,
      });
      expect(f.provider.rows).toHaveLength(0);
      expect(f.provider.create).toHaveBeenCalledTimes(1);
      await (await f.service()).ensure(f.projectId);
      expect(f.provider.create.mock.calls[0]?.[0]).toBe(
        f.provider.create.mock.calls[1]?.[0],
      );
    },
  );

  it("compare-and-set rejects simultaneous conflicting UUID observations without overwriting the winner", async () => {
    const f = await fixture();
    const other = new Provider();
    const name = await productionD1Name(f.projectId, "test");
    for (const provider of [f.provider, other])
      provider.rows.push({
        id: crypto.randomUUID(),
        name,
        jurisdiction: "none",
        readReplication: "disabled",
      });
    let release!: () => void;
    const bothObserved = new Promise<void>((resolve) => {
      release = resolve;
    });
    let observations = 0;
    for (const provider of [f.provider, other])
      provider.get.mockImplementation(async () => {
        if (++observations === 2) release();
        await bothObserved;
        return provider.rows[0] ?? null;
      });
    const outcomes = await Promise.allSettled([
      (await f.service()).ensure(f.projectId),
      (await f.service(other)).ensure(f.projectId),
    ]);
    expect(
      outcomes.filter((outcome) => outcome.status === "fulfilled"),
    ).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toEqual(
      [
        expect.objectContaining({
          reason: expect.objectContaining({ code: "deployment.failed" }),
        }),
      ],
    );
    expect([f.provider.rows[0]?.id, other.rows[0]?.id]).toContain(
      (await f.claim())?.providerId,
    );
    expect(f.provider.create).not.toHaveBeenCalled();
    expect(other.create).not.toHaveBeenCalled();
  });

  it("rejects account changes before provider access and preserves cleanup identity against relational deletion", async () => {
    const f = await fixture();
    await (await f.service()).ensure(f.projectId);
    f.provider.accountId = "2".repeat(32);
    f.provider.get.mockClear();
    await expect((await f.service()).ensure(f.projectId)).rejects.toMatchObject(
      {
        code: "deployment.failed",
      },
    );
    expect(f.provider.get).not.toHaveBeenCalled();
    expect((await f.claim())?.providerId).toBeTruthy();
    await expect(
      f.db.delete(schema.projects).where(eq(schema.projects.id, f.projectId)),
    ).rejects.toThrow();
    expect((await f.claim())?.providerId).toBeTruthy();
    expect(
      JSON.stringify(
        publicError(productionDatabaseFailure("identity_conflict")),
      ),
    ).not.toContain(f.provider.rows[0]?.id);
  });

  it("enforces unique provider ownership and ready-pair constraints in PostgreSQL", async () => {
    const first = await fixture();
    const second = await fixture();
    await (await first.service()).ensure(first.projectId);
    const claim = await first.claim();
    if (!claim) throw new Error("Missing fixture claim");
    await expect(
      second.db.insert(schema.productionDatabases).values({
        ...claim,
        projectId: second.projectId,
        name: await productionD1Name(second.projectId, "test"),
      }),
    ).rejects.toThrow();
    await expect(
      first.db
        .update(schema.productionDatabases)
        .set({ readyAt: null })
        .where(eq(schema.productionDatabases.projectId, first.projectId)),
    ).rejects.toThrow();
    expect(await second.claim()).toBeUndefined();
  });
});
