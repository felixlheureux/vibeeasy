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
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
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

it("retires Starter only after active and archived ownership is removed, preserves other catalog/source and changes the default", async () => {
  const folder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const previous = await mkdtemp(
    join(tmpdir(), "vibeeasy-retirement-migrations-"),
  );
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle;
  try {
    const journal = JSON.parse(
      await readFile(join(folder, "meta/_journal.json"), "utf8"),
    );
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx < 24,
    );
    await mkdir(join(previous, "meta"));
    await writeFile(
      join(previous, "meta/_journal.json"),
      JSON.stringify(journal),
    );
    await Promise.all(
      journal.entries.map(({ tag }: { tag: string }) =>
        copyFile(join(folder, `${tag}.sql`), join(previous, `${tag}.sql`)),
      ),
    );
    fixture = await createIsolatedDatabase(inject("databaseUrl"), previous);
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
    const workspaceId = newUuidV7();
    const actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Retirement actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Retirement fixture",
      slug: workspaceId,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    const oldIds = [newUuidV7(), newUuidV7()];
    for (const [index, id] of oldIds.entries()) {
      await db.$client.query(
        "INSERT INTO projects (id,workspace_id,name,slug,database_enabled,template_version_id,archived_at) VALUES ($1,$2,$3,$3,true,$4,$5)",
        [
          id,
          workspaceId,
          `old-${index}`,
          `01995b6f-0000-7000-8000-00000000000${index + 1}`,
          index ? new Date() : null,
        ],
      );
    }
    // Historical rows must be seeded against their actual schema, rather than
    // invoking current admission (which requires later creation-policy columns).
    const survivingId = newUuidV7();
    await db.$client.query(
      "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled, accounts_enabled, database_enabled_at) values ($1, $2, 'Surviving App', 'surviving-app', $3, true, true, $4)",
      [survivingId, workspaceId, APP_VERSION_ID, new Date()],
    );
    const historicalColumns =
      "id, workspace_id, name, slug, template_version_id, database_enabled, accounts_enabled, database_enabled_at, created_at, updated_at, last_activity_at, archived_at";
    const surviving = (
      await db.$client.query(
        `select ${historicalColumns} from projects where id = $1`,
        [survivingId],
      )
    ).rows[0];
    const sourceColumns = {
      id: schema.projectTemplateVersions.id,
      templateKey: schema.projectTemplateVersions.templateKey,
      version: schema.projectTemplateVersions.version,
      sourceRef: schema.projectTemplateVersions.sourceRef,
      databaseEnabled: schema.projectTemplateVersions.databaseEnabled,
      accountsEnabled: schema.projectTemplateVersions.accountsEnabled,
      createdAt: schema.projectTemplateVersions.createdAt,
    };
    const before = await db
      .select(sourceColumns)
      .from(schema.projectTemplateVersions)
      .where(eq(schema.projectTemplateVersions.templateKey, "app"));
    // This historical fixture owns Starter retirement and its subsequent schema,
    // not the later zero-reference App replacement. Its surviving App must remain
    // on the exact prior source while exercising current service projections.
    const retirementJournal = JSON.parse(
      await readFile(join(folder, "meta/_journal.json"), "utf8"),
    );
    retirementJournal.entries = retirementJournal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 28,
    );
    for (const { tag } of retirementJournal.entries)
      await copyFile(join(folder, `${tag}.sql`), join(previous, `${tag}.sql`));
    await writeFile(
      join(previous, "meta/_journal.json"),
      JSON.stringify(retirementJournal),
    );
    for (const id of oldIds) {
      await expect(migrate(db, { migrationsFolder: previous })).rejects.toThrow(
        /Starter retirement requires zero Project references/,
      );
      expect(
        (
          await db.$client.query(
            "SELECT count(*)::int AS n FROM project_template_versions WHERE template_key='starter'",
          )
        ).rows[0].n,
      ).toBe(2);
      expect(
        (
          await db.$client.query(
            "SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations",
          )
        ).rows[0].n,
      ).toBe(24);
      await db.delete(schema.projects).where(eq(schema.projects.id, id));
    }
    await migrate(db, { migrationsFolder: previous });
    await migrate(db, { migrationsFolder: previous });
    // Current ProjectsService reads the later ledger fields, while this
    // historical fixture intentionally stops before the App cutover.
    await db.$client.query(
      "alter table projects add column latest_saved_source_revision_id uuid, add column active_source_attempt_id uuid, add column source_writer_epoch bigint not null default 0, add column source_save_sequence bigint not null default 0",
    );
    expect(
      (
        await db
          .select({ key: schema.projectTemplates.key })
          .from(schema.projectTemplates)
      )
        .map((row) => row.key)
        .sort(),
    ).toEqual(["app", "basic", "game", "website"]);
    expect(
      await db
        .select(sourceColumns)
        .from(schema.projectTemplateVersions)
        .where(eq(schema.projectTemplateVersions.templateKey, "app")),
    ).toEqual(before);
    expect(
      (
        await db.query.projectTemplateVersions.findFirst({
          where: eq(schema.projectTemplateVersions.id, APP_VERSION_ID),
        })
      )?.databaseRequired,
    ).toBe(true);
    expect(
      (
        await db.$client.query(
          `select ${historicalColumns} from projects where id = $1`,
          [survivingId],
        )
      ).rows[0],
    ).toEqual(surviving);
    expect(
      await new ProjectsService(db).get(actor, formatProjectId(survivingId)),
    ).toMatchObject({
      name: "Surviving App",
      database_enabled: true,
      development_state: "unknown",
    });
    await expect(
      new ProjectsService(db).create(actor, {
        name: "Forbidden source",
        template: "starter",
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    const [defaultProject] = await db
      .insert(schema.projects)
      .values({
        id: newUuidV7(),
        workspaceId,
        name: "Default",
        slug: "default",
        databaseEnabled: true,
      })
      .returning();
    expect(defaultProject?.templateVersionId).toBe(APP_VERSION_ID);
    expect(
      (await db.select().from(schema.projectTemplateVersions)).length,
    ).toBe(4);
    // The separately owned newer v1 cutover must refuse this surviving Project.
    await expect(migrate(db, { migrationsFolder: folder })).rejects.toThrow(
      /App v1 artifact cutover requires zero Project references/,
    );
    expect(
      await db
        .select(sourceColumns)
        .from(schema.projectTemplateVersions)
        .where(eq(schema.projectTemplateVersions.templateKey, "app")),
    ).toEqual(before);
    expect(
      (
        await db.$client.query(
          `select ${historicalColumns} from projects where id = $1`,
          [survivingId],
        )
      ).rows[0],
    ).toEqual(surviving);
    await expect(
      db
        .update(schema.projectTemplateVersions)
        .set({ sourceRef: "altered" })
        .where(eq(schema.projectTemplateVersions.id, APP_VERSION_ID)),
    ).rejects.toMatchObject({
      cause: { message: "Template versions are immutable" },
    });
  } finally {
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(previous, { recursive: true, force: true });
  }
});
