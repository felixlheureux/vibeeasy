import { newUuidV7, parseProjectId } from "@vibeeasy/contracts";
import { createDb, type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
} from "vitest";
import { ProjectsService } from "../../src/projects/service.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

describe("Project naming (PostgreSQL)", () => {
  let db: Database;
  let connections: Database[];
  let owners: { workspaceId: string; userId: string }[];
  let fixtureDatabase: Awaited<ReturnType<typeof createIsolatedDatabase>>;

  beforeAll(async () => {
    fixtureDatabase = await createIsolatedDatabase(inject("databaseUrl"));
  });
  afterAll(async () => {
    await fixtureDatabase?.dispose();
  });

  function connection() {
    const handle = createDb({
      HYPERDRIVE: { connectionString: fixtureDatabase.databaseUrl },
    });
    connections.push(handle);
    return handle;
  }
  function service(handle = db) {
    return new ProjectsService(handle);
  }
  async function owner() {
    const fixture = { workspaceId: newUuidV7(), userId: newUuidV7() };
    owners.push(fixture);
    await db.insert(schema.user).values({
      id: fixture.userId,
      name: "Naming actor",
      email: `${fixture.userId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: fixture.workspaceId,
      name: "Naming workspace",
      slug: fixture.workspaceId,
    });
    await db.insert(schema.workspaceMembers).values({
      workspaceId: fixture.workspaceId,
      userId: fixture.userId,
      role: "owner",
    });
    return fixture;
  }
  beforeEach(() => {
    connections = [];
    owners = [];
    db = connection();
  });
  afterEach(async () => {
    try {
      for (const fixture of owners) {
        await db
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, fixture.workspaceId));
        await db.delete(schema.user).where(eq(schema.user.id, fixture.userId));
      }
    } finally {
      await Promise.all(connections.map((handle) => handle.$client.end()));
    }
  });

  it("persists canonical names, recovers natural and keyed retries, and permits cross-workspace reuse", async () => {
    const actor = await owner();
    const key = newUuidV7();
    const first = await service().create(actor, {
      name: "  Calculateur Finances Que\u0301bec  ",
      idempotency_key: key,
    });
    expect(first).toMatchObject({
      name: "Calculateur Finances Québec",
      slug: "calculateur-finances-quebec",
    });
    expect(
      await service().create(actor, { name: first.name, idempotency_key: key }),
    ).toEqual(first);
    expect(await service().create(actor, { name: first.name })).toEqual(first);
    for (const name of [
      "Calculateur Finances Quebec",
      "CALCULATEUR FINANCES QUÉBEC",
      "Calculateur-Finances-Québec",
    ]) {
      await expect(service().create(actor, { name })).rejects.toMatchObject({
        code: "project.slug_conflict",
      });
    }
    const other = await service().create(await owner(), { name: first.name });
    expect(other.slug).toBe(first.slug);
    expect(other.id).not.toBe(first.id);
  });

  it("requires the same intended template for natural recovery", async () => {
    const actor = await owner();
    await service().create(actor, { name: "Québec" });
    await expect(
      service().create(actor, {
        name: "Québec",
        template: "different-template",
      }),
    ).rejects.toMatchObject({ code: "project.slug_conflict" });
  });

  it("regenerates slugs on rename, converges normalized no-ops, and preserves rows on active or archived conflicts", async () => {
    const actor = await owner();
    const first = await service().create(actor, { name: "Initial name" });
    const reserved = await service().create(actor, { name: "Québec" });
    const renamed = await service().rename(actor, first.id, {
      name: "  De\u0301ja\u0300 Vu  ",
    });
    expect(renamed).toMatchObject({
      id: first.id,
      name: "Déjà Vu",
      slug: "deja-vu",
    });
    expect(
      await service().rename(actor, first.id, {
        name: " De\u0301ja\u0300 Vu ",
      }),
    ).toEqual(renamed);
    for (const archived of [false, true]) {
      if (archived) await service().archive(actor, reserved.id);
      await expect(
        service().rename(actor, first.id, { name: "Quebec" }),
      ).rejects.toMatchObject({ code: "project.slug_conflict" });
      expect(await service().get(actor, first.id)).toEqual(renamed);
    }
    await expect(
      service().create(actor, { name: reserved.name }),
    ).rejects.toMatchObject({ code: "project.slug_conflict" });
    await service().reopen(actor, reserved.id);
    expect((await service().get(actor, reserved.id)).slug).toBe("quebec");
  });

  it.each(["identical", "distinct"])(
    "concurrent %s create intents preserve one row",
    async (kind) => {
      const actor = await owner();
      const results = await Promise.allSettled([
        service(connection()).create(actor, { name: "Québec" }),
        service(connection()).create(actor, {
          name: kind === "identical" ? "Que\u0301bec" : "Quebec",
        }),
      ]);
      const successes = results.filter(
        (result) => result.status === "fulfilled",
      );
      expect(successes).toHaveLength(kind === "identical" ? 2 : 1);
      if (kind === "identical") {
        expect(successes[0]?.value.id).toBe(successes[1]?.value.id);
      } else {
        expect(
          results.find((result) => result.status === "rejected"),
        ).toMatchObject({ reason: { code: "project.slug_conflict" } });
      }
      const rows = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.workspaceId, actor.workspaceId));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.slug).toBe("quebec");
    },
  );

  it.each(["create", "rename"])(
    "resolves an overlapping create/rename with %s winning atomically",
    async (winner) => {
      const actor = await owner();
      const original = await service().create(actor, { name: "Original" });
      const blocked = connection();
      const rival = connection();
      const fixtureName = `naming_${actor.workspaceId.replaceAll("-", "")}`;
      const { rows: pidRows } = await blocked.$client.query<{ pid: number }>(
        "select pg_backend_pid() as pid",
      );
      // Block the losing statement after its service preflight. The winning
      // statement commits before release, exercising PostgreSQL's unique guard
      // and create's post-insert conflict recovery rather than only its preflight.
      const event = winner === "rename" ? "insert" : "update";
      await db.$client.query(`create function ${fixtureName}() returns trigger language plpgsql as $$
      begin perform pg_advisory_xact_lock(hashtext('${fixtureName}')); return new; end $$`);
      await db.$client.query(`create trigger ${fixtureName} before ${event} on projects
      for each row when (new.workspace_id = '${actor.workspaceId}'::uuid) execute function ${fixtureName}()`);
      await db.$client.query("select pg_advisory_lock(hashtext($1))", [
        fixtureName,
      ]);
      const loser = Promise.allSettled([
        winner === "rename"
          ? service(blocked).create(actor, { name: "Quebec" })
          : service(blocked).rename(actor, original.id, { name: "Québec" }),
      ]);
      try {
        await expect
          .poll(async () => {
            const { rows } = await db.$client.query<{ waiting: boolean }>(
              "select wait_event = 'advisory' as waiting from pg_stat_activity where pid = $1",
              [pidRows[0]?.pid],
            );
            return rows[0]?.waiting;
          })
          .toBe(true);
        const won =
          winner === "rename"
            ? await service(rival).rename(actor, original.id, {
                name: "Québec",
              })
            : await service(rival).create(actor, { name: "Quebec" });
        expect(won.slug).toBe("quebec");
      } finally {
        await db.$client.query("select pg_advisory_unlock(hashtext($1))", [
          fixtureName,
        ]);
        await loser;
        await db.$client.query(`drop trigger ${fixtureName} on projects`);
        await db.$client.query(`drop function ${fixtureName}()`);
      }
      expect(await loser).toMatchObject([
        { status: "rejected", reason: { code: "project.slug_conflict" } },
      ]);
      const rows = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.workspaceId, actor.workspaceId));
      expect(rows.filter((row) => row.slug === "quebec")).toHaveLength(1);
      if (winner === "create") {
        expect(await service().get(actor, original.id)).toEqual(original);
      } else {
        expect(rows).toHaveLength(1);
        expect(rows[0]?.id).toBe(parseProjectId(original.id));
      }
    },
  );
});
