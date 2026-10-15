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
  newUuidV7,
  ProjectResourceSchema,
  parseProjectId,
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
import { createIsolatedDatabase } from "./support/isolated-database.js";

it("upgrades historical Projects and copies immutable template capability once through Project admission", async () => {
  const migrationsFolder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const oldMigrations = await mkdtemp(
    join(tmpdir(), "vibeeasy-capability-migrations-"),
  );
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle;
  try {
    // Run the actual pre-capability history, seed old Projects, then use the
    // ordinary migrator for the upgrade. Never rewrite committed history.
    const journal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as {
      entries: { idx: number; tag: string }[];
    };
    journal.entries = journal.entries.filter((entry) => entry.idx < 13);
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
    const workspaceId = newUuidV7();
    const actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Capability actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Capability workspace",
      slug: workspaceId,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    const oldIds = [newUuidV7(), newUuidV7()];
    for (const [index, id] of oldIds.entries()) {
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, archived_at) values ($1, $2, $3, $3, $4)",
        [id, workspaceId, `historical-${index}`, index ? new Date() : null],
      );
    }
    const preRetirementJournal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    );
    preRetirementJournal.entries = preRetirementJournal.entries.filter(
      (entry: { idx: number }) => entry.idx < 24,
    );
    for (const { tag } of preRetirementJournal.entries)
      await copyFile(
        join(migrationsFolder, `${tag}.sql`),
        join(oldMigrations, `${tag}.sql`),
      );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(preRetirementJournal),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    const historical = await db
      .select({
        databaseEnabled: schema.projects.databaseEnabled,
        databaseEnabledAt: schema.projects.databaseEnabledAt,
        templateVersionId: schema.projects.templateVersionId,
      })
      .from(schema.projects);
    expect(historical).toHaveLength(2);
    for (const row of historical) {
      expect(row.databaseEnabled).toBe(true);
      expect(row.databaseEnabledAt).toBeNull();
      expect(row.templateVersionId).toBe(
        "01995b6f-0000-7000-8000-000000000001",
      );
    }
    const retained = await db
      .select({
        id: schema.projectTemplateVersions.id,
        templateKey: schema.projectTemplateVersions.templateKey,
        version: schema.projectTemplateVersions.version,
        databaseEnabled: schema.projectTemplateVersions.databaseEnabled,
        accountsEnabled: schema.projectTemplateVersions.accountsEnabled,
        sourceRef: schema.projectTemplateVersions.sourceRef,
        createdAt: schema.projectTemplateVersions.createdAt,
      })
      .from(schema.projectTemplateVersions);
    expect(
      retained
        .map((row) => [row.templateKey, row.version, row.databaseEnabled])
        .sort(),
    ).toEqual([
      ["app", "1", true],
      ["basic", "1", false],
      ["game", "1", false],
      ["starter", "1", true],
      ["starter", "2", true],
      ["website", "1", false],
    ]);
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    await migrate(db, { migrationsFolder });
    const instance = new ProjectsService(db);
    const input = { name: "New App", idempotency_key: "capability-intent" };
    const created = await instance.create(actor, input);
    expect(created.database_enabled).toBe(true);
    expect(created.description).toBeNull();
    expect(created.checkpoint_available).toBe(false);
    expect(ProjectResourceSchema.parse(created)).toEqual(created);
    expect(Object.keys(created).sort()).toEqual(
      [
        "checkpoint_available",
        "id",
        "object",
        "name",
        "slug",
        "database_enabled",
        "description",
        "development_state",
        "created_at",
        "updated_at",
        "last_activity_at",
      ].sort(),
    );
    const [row] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(created.id)));
    expect(row?.databaseEnabledAt).toBeInstanceOf(Date);
    expect(
      (await instance.getAuthorizedProject(actor, created.id)).databaseEnabled,
    ).toBe(true);

    // Fixture-owned catalog: reinsert the unused supported Basic descriptor
    // with true (opposite its normal default) to prove admission copies data, not template names.
    // Existing immutable versions are never UPDATEd and other template records are retained.
    // Admission uses the exact current published artifact, while the historical
    // snapshot above remains evidence for capability backfill.
    const version = (
      await db.select().from(schema.projectTemplateVersions)
    ).find((entry) => entry.templateKey === "basic" && entry.version === "1");
    if (!version) throw new Error("Missing Basic v1");
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: null })
      .where(eq(schema.projectTemplates.key, "basic"));
    await db
      .delete(schema.projectTemplateVersions)
      .where(eq(schema.projectTemplateVersions.id, version.id));
    await db
      .insert(schema.projectTemplateVersions)
      .values({ ...version, databaseEnabled: true });
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: version.id })
      .where(eq(schema.projectTemplates.key, "basic"));
    const disabled = await instance.create(actor, {
      name: "Catalog override",
      template: "basic",
    });
    expect(disabled.database_enabled).toBe(true);
    const [disabledRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(disabled.id)));
    expect(disabledRow?.databaseEnabledAt).toBeInstanceOf(Date);
    expect(
      (await instance.getAuthorizedProject(actor, disabled.id)).databaseEnabled,
    ).toBe(true);
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: null })
      .where(eq(schema.projectTemplates.key, "basic"));
    expect(
      await instance.create(actor, {
        name: "Catalog override",
        template: "basic",
      }),
    ).toEqual(disabled);
    expect(
      (
        await instance.create(actor, {
          name: "Enabled fixture",
          template: "app",
        })
      ).database_enabled,
    ).toBe(true);
    expect(await instance.create(actor, input)).toEqual(created);
    expect(
      (await instance.list(actor)).projects.every(
        (project) => typeof project.database_enabled === "boolean",
      ),
    ).toBe(true);
    expect(
      (await instance.search(actor, { query: "Catalog override" })).projects[0]
        ?.database_enabled,
    ).toBe(true);
    await expect(
      db
        .update(schema.projectTemplateVersions)
        .set({ databaseEnabled: false })
        .where(eq(schema.projectTemplateVersions.id, version.id)),
    ).rejects.toThrow();
  } finally {
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(oldMigrations, { recursive: true, force: true });
  }
});
