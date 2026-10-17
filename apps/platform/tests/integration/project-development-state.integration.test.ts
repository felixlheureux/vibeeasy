import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatProjectId,
  newUuidV7,
  ProjectResourceSchema,
} from "@vibeeasy/contracts";
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  type Database,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { expect, inject, it } from "vitest";
import { ProjectsService } from "../../src/projects/service.js";
import { APP_VERSION_ID } from "../../src/projects/templates/registry.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

it("preserves legacy unknown, defaults only future Projects and admits one monotonic transition", async () => {
  const migrationsFolder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const oldMigrations = await mkdtemp(
    join(tmpdir(), "vibeeasy-development-state-"),
  );
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle;
  let concurrentDb: Database | undefined;
  let concurrentDbHandle: ConnectedDatabaseHandle;
  try {
    const journal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: { idx: number; tag: string }[] };
    journal.entries = journal.entries.filter((entry) => entry.idx < 26);
    await mkdir(join(oldMigrations, "meta"));
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(journal),
    );
    await Promise.all(
      journal.entries.map(({ tag }) =>
        copyFile(
          join(migrationsFolder, `${tag}.sql`),
          join(oldMigrations, `${tag}.sql`),
        ),
      ),
    );
    fixture = await createIsolatedDatabase(
      inject("databaseUrl"),
      oldMigrations,
    );
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
    concurrentDbHandle = await createConnectedDatabase(fixture.databaseUrl);
    concurrentDb = concurrentDbHandle.db;
    const workspaceId = newUuidV7();
    const actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "History",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "History", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    const legacyId = newUuidV7();
    await db.$client.query(
      "insert into projects (id, workspace_id, name, slug, database_enabled) values ($1, $2, 'Legacy', 'legacy', false)",
      [legacyId, workspaceId],
    );
    // Preserve the historical App source while applying this fixture's state
    // migration/current schema; the later App replacement owns a separate guard.
    const stateJournal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    );
    stateJournal.entries = stateJournal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 28,
    );
    for (const { tag } of stateJournal.entries)
      await copyFile(
        join(migrationsFolder, `${tag}.sql`),
        join(oldMigrations, `${tag}.sql`),
      );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(stateJournal),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    // Current ProjectsService uses the later source-ledger fields. This fixture
    // stops before that migration to test the independent App cutover guard.
    await db.$client.query(
      "alter table projects add column latest_saved_source_revision_id uuid, add column active_source_attempt_id uuid, add column source_writer_epoch bigint not null default 0, add column source_save_sequence bigint not null default 0",
    );
    const service = new ProjectsService(db);
    const concurrentService = new ProjectsService(concurrentDb);
    const id = formatProjectId(legacyId);
    const legacy = await service.get(actor, id);
    expect(legacy.development_state).toBe("unknown");
    expect(ProjectResourceSchema.parse(legacy)).toEqual(legacy);
    // Historical schema fixture cannot invoke current admission against retired bytes.
    const freshId = newUuidV7();
    await db.insert(schema.projects).values({
      id: freshId,
      workspaceId,
      name: "Fresh History",
      slug: "fresh-history",
      databaseEnabled: false,
    });
    const created = await service.get(actor, formatProjectId(freshId));
    expect(created.development_state).toBe("not_started");
    expect((await service.list(actor)).projects).toContainEqual(legacy);
    await expect(
      service.get({ userId: "unrelated" }, id),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    await expect(
      db.$client.query(
        "update projects set development_state = 'ready' where id = $1",
        [legacyId],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // An actual PostgreSQL audit trigger proves duplicate/stale/concurrent calls
    // perform one row write. DDL and competing connections stay fixture-local.
    await db.$client.query(
      "create table history_writes (project_id uuid not null)",
    );
    await db.$client.query(
      "create function count_history_write() returns trigger language plpgsql as $$ begin insert into history_writes values (new.id); return new; end $$",
    );
    await db.$client.query(
      "create trigger history_write after update of development_state on projects for each row execute function count_history_write()",
    );
    const authorized = await service.getAuthorizedProject(actor, id);
    await expect(
      service.markDevelopmentStarted({ userId: "unrelated" }, authorized),
    ).rejects.toMatchObject({ code: "workspace.not_found" });
    expect((await service.get(actor, id)).development_state).toBe("unknown");
    await Promise.all([
      service.markDevelopmentStarted(actor, authorized),
      concurrentService.markDevelopmentStarted(actor, authorized),
    ]);
    await service.markDevelopmentStarted(actor, authorized);
    await service.markDevelopmentStarted(
      actor,
      await service.getAuthorizedProject(actor, id),
    );
    expect(
      (await db.$client.query("select * from history_writes")).rowCount,
    ).toBe(1);
    const started = await service.get(actor, id);
    expect(started.development_state).toBe("started");
    expect(started.last_activity_at).toBe(legacy.last_activity_at);
    expect(started.updated_at).toBe(legacy.updated_at);
    const [row] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, legacyId));
    expect(row?.developmentState).toBe("started");
    const beforeCutover = await service.get(actor, id);
    await expect(migrate(db, { migrationsFolder })).rejects.toThrow(
      /App v1 artifact cutover requires zero Project references/,
    );
    expect(
      (
        await db.query.projectTemplateVersions.findFirst({
          where: eq(schema.projectTemplateVersions.id, APP_VERSION_ID),
        })
      )?.sourceRef,
    ).toBe(
      "app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0",
    );
    expect(await service.get(actor, id)).toEqual(beforeCutover);
  } finally {
    await concurrentDbHandle?.close();
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(oldMigrations, { recursive: true, force: true });
  }
});
