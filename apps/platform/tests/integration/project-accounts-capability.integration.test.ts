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
import { newUuidV7, parseProjectId } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { expect, inject, it } from "vitest";
import { WorkspaceSourceService } from "../../src/ide/workspace-source.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  RETAINED_APP_SOURCE_REF,
} from "../../src/projects/templates/registry.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

it("backfills old Projects false and copies immutable Accounts capability only on new admission", async () => {
  const migrationsFolder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const oldMigrations = await mkdtemp(
    join(tmpdir(), "vibeeasy-accounts-migrations-"),
  );
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: ReturnType<typeof createDb> | undefined;
  try {
    const journal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: { idx: number; tag: string }[] };
    journal.entries = journal.entries.filter((entry) => entry.idx < 16);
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
    db = createDb(fixture.databaseUrl);
    const workspaceId = newUuidV7();
    const actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Accounts actor",
      email: `${actor.userId}@example.invalid`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Accounts workspace",
      slug: workspaceId,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    for (const archived of [false, true]) {
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled, archived_at) values ($1, $2, $3, $3, $4, true, $5)",
        [
          newUuidV7(),
          workspaceId,
          `historical-${archived}`,
          APP_VERSION_ID,
          archived ? new Date() : null,
        ],
      );
    }
    // Prove the Task-303 upgrade independently of the later pre-use cutover.
    const currentJournal = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    );
    const journalEntriesThrough19 = currentJournal.entries.filter(
      (entry: { idx: number }) => entry.idx >= 18 && entry.idx <= 19,
    );
    currentJournal.entries = currentJournal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 16,
    );
    await copyFile(
      join(migrationsFolder, "0016_nosy_sabretooth.sql"),
      join(oldMigrations, "0016_nosy_sabretooth.sql"),
    );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(currentJournal),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    expect(
      (
        await db
          .select({ accountsEnabled: schema.projects.accountsEnabled })
          .from(schema.projects)
      ).map((row) => row.accountsEnabled),
    ).toEqual([false, false]);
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
        .map((row) => [row.templateKey, row.version, row.accountsEnabled])
        .sort(),
    ).toEqual([
      ["app", "1", true],
      ["starter", "1", false],
      ["starter", "2", false],
    ]);
    // Active and archived references both veto artifact mutation. A rejected
    // migrator transaction must leave catalog bytes and immutability intact.
    let oldSourceRef =
      "app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76";
    const cutoverDb = db;
    const rejectCutover = async () => {
      await expect(migrate(cutoverDb, { migrationsFolder })).rejects.toThrow(
        /zero Project references/,
      );
      expect(
        (
          await cutoverDb
            .select({
              accountsEnabled: schema.projectTemplateVersions.accountsEnabled,
              sourceRef: schema.projectTemplateVersions.sourceRef,
            })
            .from(schema.projectTemplateVersions)
            .where(eq(schema.projectTemplateVersions.id, APP_VERSION_ID))
        )[0]?.sourceRef,
      ).toBe(oldSourceRef);
      await expect(
        cutoverDb
          .update(schema.projectTemplateVersions)
          .set({ sourceRef: "unexpected" })
          .where(eq(schema.projectTemplateVersions.id, APP_VERSION_ID)),
      ).rejects.toMatchObject({
        cause: { message: "Template versions are immutable" },
      });
    };
    await rejectCutover();
    await db.$client.query(
      "delete from projects where workspace_id = $1 and archived_at is null",
      [workspaceId],
    );
    await rejectCutover();
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    // Apply the original authentication artifact independently, then prove the
    // cookie correction also rejects active and archived references.
    currentJournal.entries.push({
      idx: 17,
      version: "7",
      when: 1791397375179,
      tag: "0017_app_accounts_artifact",
      breakpoints: true,
    });
    await copyFile(
      join(migrationsFolder, "0017_app_accounts_artifact.sql"),
      join(oldMigrations, "0017_app_accounts_artifact.sql"),
    );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(currentJournal),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    oldSourceRef =
      "app/1/sha256:003be03e22d64ab062e137d2310be0f4e0a04abfe1a9ace4d1791ead16c1228f";
    for (const archived of [false, true])
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled, archived_at) values ($1, $2, $3, $3, $4, true, $5)",
        [
          newUuidV7(),
          workspaceId,
          `cookie-${archived}`,
          APP_VERSION_ID,
          archived ? new Date() : null,
        ],
      );
    await rejectCutover();
    await db.$client.query(
      "delete from projects where workspace_id = $1 and archived_at is null",
      [workspaceId],
    );
    await rejectCutover();
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    // Apply through 0019, then independently veto the authorized v1 replacement
    // with both active and archived references. Rejection restores its trigger.
    currentJournal.entries.push(...journalEntriesThrough19);
    for (const { tag } of journalEntriesThrough19)
      await copyFile(
        join(migrationsFolder, `${tag}.sql`),
        join(oldMigrations, `${tag}.sql`),
      );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(currentJournal),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    oldSourceRef =
      "app/1/sha256:c5e06f55f7496c06a22010cb610561c1838d3d3ad738e10bc412ed1cd6bb2160";
    for (const archived of [false, true])
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled, archived_at) values ($1, $2, $3, $3, $4, true, $5)",
        [
          newUuidV7(),
          workspaceId,
          `ordinary-auth-${archived}`,
          APP_VERSION_ID,
          archived ? new Date() : null,
        ],
      );
    await rejectCutover();
    await db.$client.query(
      "delete from projects where workspace_id = $1 and archived_at is null",
      [workspaceId],
    );
    await rejectCutover();
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    // Independently prove the local-origin v1 cutover preserves all referenced source.
    const through28 = JSON.parse(
      await readFile(join(migrationsFolder, "meta/_journal.json"), "utf8"),
    );
    through28.entries = through28.entries.filter(
      (entry: { idx: number }) => entry.idx <= 28,
    );
    for (const { tag } of through28.entries)
      await copyFile(
        join(migrationsFolder, `${tag}.sql`),
        join(oldMigrations, `${tag}.sql`),
      );
    await writeFile(
      join(oldMigrations, "meta/_journal.json"),
      JSON.stringify(through28),
    );
    await migrate(db, { migrationsFolder: oldMigrations });
    oldSourceRef = RETAINED_APP_SOURCE_REF;
    for (const archived of [false, true])
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled, archived_at) values ($1, $2, $3, $3, $4, true, $5)",
        [
          newUuidV7(),
          workspaceId,
          `local-origin-${archived}`,
          APP_VERSION_ID,
          archived ? new Date() : null,
        ],
      );
    await rejectCutover();
    await db.$client.query(
      "delete from projects where workspace_id = $1 and archived_at is null",
      [workspaceId],
    );
    await rejectCutover();
    await db
      .delete(schema.projects)
      .where(eq(schema.projects.workspaceId, workspaceId));
    await migrate(db, { migrationsFolder });
    await migrate(db, { migrationsFolder }); // applied history is safe to rerun
    expect(
      (
        await db
          .select()
          .from(schema.projectTemplateVersions)
          .where(eq(schema.projectTemplateVersions.id, APP_VERSION_ID))
      )[0],
    ).toMatchObject({ sourceRef: APP_SOURCE_REF, accountsEnabled: true });
    const service = new ProjectsService(db);
    const input = {
      name: "New accounts App",
      idempotency_key: "accounts-intent",
    };
    const [created, concurrent] = await Promise.all([
      service.create(actor, input),
      service.create(actor, input),
    ]);
    expect(concurrent.id).toBe(created.id);
    const [appRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(created.id)));
    expect(appRow?.accountsEnabled).toBe(true);
    expect(created).not.toHaveProperty("accounts_enabled");
    expect(JSON.stringify(created)).not.toMatch(/secret|derivation/i);
    const basicCreated = await service.create(actor, {
      name: "No Accounts Basic",
      template: "basic",
    });
    const [basicRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(basicCreated.id)));
    expect(basicRow?.accountsEnabled).toBe(false);
    const sources = new WorkspaceSourceService(db);
    expect(
      (await sources.template(parseProjectId(created.id))).accountsEnabled,
    ).toBe(true);
    expect(
      (await sources.template(parseProjectId(basicCreated.id))).accountsEnabled,
    ).toBe(false);
    // Catalog pointer changes cannot recopy capability onto an admitted Project.
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: null })
      .where(eq(schema.projectTemplates.key, "basic"));
    expect((await service.create(actor, input)).id).toBe(created.id);
    expect(
      (
        await service.create(actor, {
          name: "No Accounts Basic",
          template: "basic",
        })
      ).id,
    ).toBe(basicCreated.id);
    await expect(
      db
        .update(schema.projectTemplateVersions)
        .set({ accountsEnabled: false })
        .where(eq(schema.projectTemplateVersions.id, APP_VERSION_ID)),
    ).rejects.toMatchObject({
      cause: { message: "Template versions are immutable" },
    });
    const [unchanged] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(created.id)));
    expect(unchanged?.accountsEnabled).toBe(true);
    // Published Basic has no Accounts. Fixture-owned future families also default off.
    const basic = await db.query.projectTemplateVersions.findFirst({
      where: eq(schema.projectTemplateVersions.templateKey, "basic"),
    });
    expect(basic?.accountsEnabled).toBe(false);
    for (const key of [
      "accounts-fixture-basic",
      "accounts-fixture-website",
      "accounts-fixture-game",
    ]) {
      await db.insert(schema.projectTemplates).values({ key });
      const [version] = await db
        .insert(schema.projectTemplateVersions)
        .values({
          id: newUuidV7(),
          templateKey: key,
          version: "1",
          databaseEnabled: false,
          sourceRef: "fixture-only",
        })
        .returning();
      expect(version?.accountsEnabled).toBe(false);
    }
  } finally {
    await db?.$client.end();
    await fixture?.dispose();
    await rm(oldMigrations, { recursive: true, force: true });
  }
});
