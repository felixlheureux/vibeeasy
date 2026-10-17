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
import {
  type ConnectedDatabaseHandle,
  createConnectedDatabase,
  type Database,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { expect, inject, it } from "vitest";
import { WorkspaceSourceService } from "../../src/ide/workspace-source.js";
import { ProjectsService } from "../../src/projects/service.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  templateSource,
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
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle;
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
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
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
    oldSourceRef =
      "app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0";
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
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(oldMigrations, { recursive: true, force: true });
  }
});

it("publishes preview-free descriptors only after active and archived source is preserved", async () => {
  const folder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const previous = await mkdtemp(join(tmpdir(), "vibeeasy-preview-free-"));
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle;
  try {
    const journal = JSON.parse(
      await readFile(join(folder, "meta/_journal.json"), "utf8"),
    );
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx < 30,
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
    const competingHandle = await createConnectedDatabase(fixture.databaseUrl);
    const competing = competingHandle.db;
    try {
      await db.$client.query("begin");
      const publication = await readFile(
        join(folder, "0030_preview_free_templates.sql"),
        "utf8",
      );
      await db.$client.query(
        publication.split("--> statement-breakpoint")[0] ?? "",
      );
      for (const table of [
        "projects",
        "project_templates",
        "project_template_versions",
        "development_checkpoints",
        "development_source_backups",
        "development_db_snapshots",
      ]) {
        await competing.$client.query("begin");
        try {
          await expect(
            competing.$client.query(
              `lock table ${table} in row exclusive mode nowait`,
            ),
          ).rejects.toMatchObject({ code: "55P03" });
        } finally {
          await competing.$client.query("rollback");
        }
      }
    } finally {
      await db.$client.query("rollback");
      await competingHandle.close();
    }
    const workspaceId = newUuidV7();
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Preserved source", slug: workspaceId });
    const before = (
      await db.$client.query(
        "select * from project_template_versions order by id",
      )
    ).rows;
    const ids: string[] = [];
    for (const templateVersionId of [
      APP_VERSION_ID,
      "01995b6f-0000-7000-8000-000000000006",
      "01995b6f-0000-7000-8000-000000000008",
    ]) {
      for (const archived of [false, true]) {
        const id = newUuidV7();
        ids.push(id);
        await db.$client.query(
          "insert into projects (id, workspace_id, name, slug, template_version_id, database_enabled) values ($1, $2, $3, $3, $4, false)",
          [id, workspaceId, id, templateVersionId],
        );
        if (archived)
          await db.$client.query(
            "update projects set archived_at = now() where id = $1",
            [id],
          );
      }
    }
    const database = db;
    const reject = async () => {
      await expect(
        migrate(database, { migrationsFolder: folder }),
      ).rejects.toThrow(/requires preserved source/);
      expect(
        (
          await database.$client.query(
            "select * from project_template_versions order by id",
          )
        ).rows,
      ).toEqual(before);
      // Rollback cannot leave the immutable guard disabled.
      await expect(
        database.$client.query(
          "update project_template_versions set source_ref = 'forged' where template_key='basic'",
        ),
      ).rejects.toThrow(/immutable/);
    };
    await reject();
    for (const [index, id] of ids.entries()) {
      const backupId = newUuidV7(),
        checkpointId = newUuidV7();
      await db.insert(schema.developmentSourceBackups).values({
        id: backupId,
        projectId: id,
        providerBackupId: newUuidV7(),
        dir: "/workspace/project",
        sizeBytes: 42,
        sha256: "a".repeat(64),
        format: "tar+zstd/1",
        gitCommitSha: "b".repeat(40),
      });
      await db.insert(schema.developmentCheckpoints).values({
        id: checkpointId,
        projectId: id,
        sourceBackupId: backupId,
        sequence: 1,
        status: "staged",
      });
      await db
        .update(schema.projects)
        .set({
          currentDevelopmentCheckpointId: checkpointId,
          developmentCheckpointSequence: 1,
        })
        .where(eq(schema.projects.id, id));
      await reject(); // A pointer, backup row or staged checkpoint alone is insufficient.
      let snapshotId: string | undefined;
      if (index === ids.length - 1) {
        snapshotId = newUuidV7();
        await db.insert(schema.developmentDbSnapshots).values({
          id: snapshotId,
          projectId: id,
          objectKey: `fixture/${snapshotId}`,
          sha256: "c".repeat(64),
          sizeBytes: 32,
          formatVersion: 1,
          status: "staging",
        });
        await db
          .update(schema.developmentCheckpoints)
          .set({ snapshotId })
          .where(eq(schema.developmentCheckpoints.id, checkpointId));
      }
      await db
        .update(schema.developmentCheckpoints)
        .set({ status: "ready", readyAt: new Date() })
        .where(eq(schema.developmentCheckpoints.id, checkpointId));
      if (snapshotId) {
        await reject(); // Ready source does not forgive a staging paired DB snapshot.
        await db
          .update(schema.developmentDbSnapshots)
          .set({ status: "ready", readyAt: new Date() })
          .where(eq(schema.developmentDbSnapshots.id, snapshotId));
      }
      if (index < ids.length - 1) await reject(); // Includes the last archived consumer.
    }
    const sources = await Promise.all(
      ids.map((id) =>
        new WorkspaceSourceService(database).currentCheckpoint(id),
      ),
    );
    // Later 0031 intentionally removes only archival; compare every retained field.
    // Its own seeded migration suite proves formerly archived membership/data access.
    const retainedProjectRows = async () =>
      (
        await database.$client.query(
          "select to_jsonb(p) - 'archived_at' - 'latest_saved_source_revision_id' - 'active_source_attempt_id' - 'source_writer_epoch' - 'source_save_sequence' as value from projects p order by id",
        )
      ).rows;
    const projectRows = await retainedProjectRows();
    const backups = (
      await db.$client.query(
        "select * from development_source_backups order by id",
      )
    ).rows;
    await db.$client.query(
      "alter table project_template_versions disable trigger project_template_versions_immutable",
    );
    await db.$client.query(
      "update project_template_versions set source_ref = 'unexpected' where template_key='basic'",
    );
    await db.$client.query(
      "alter table project_template_versions enable trigger project_template_versions_immutable",
    );
    await expect(migrate(db, { migrationsFolder: folder })).rejects.toThrow(
      /exact prior basic descriptor/,
    );
    await db.$client.query(
      "alter table project_template_versions disable trigger project_template_versions_immutable",
    );
    await db.$client.query(
      "update project_template_versions set source_ref = $1 where template_key='basic'",
      [
        before.find(
          (row: { template_key: string }) => row.template_key === "basic",
        ).source_ref,
      ],
    );
    await db.$client.query(
      "alter table project_template_versions enable trigger project_template_versions_immutable",
    );
    await migrate(db, { migrationsFolder: folder });
    await migrate(db, { migrationsFolder: folder }); // Lost acknowledgement: applied history converges.
    expect(
      await Promise.all(
        ids.map((id) =>
          new WorkspaceSourceService(database).currentCheckpoint(id),
        ),
      ),
    ).toEqual(sources);
    expect(await retainedProjectRows()).toEqual(projectRows);
    expect(
      (
        await db.$client.query(
          "select latest_saved_source_revision_id, active_source_attempt_id, source_writer_epoch, source_save_sequence from projects order by id",
        )
      ).rows,
    ).toEqual(
      ids.map(() => ({
        latest_saved_source_revision_id: null,
        active_source_attempt_id: null,
        source_writer_epoch: "0",
        source_save_sequence: "0",
      })),
    );
    expect(
      (
        await db.$client.query(
          "select * from development_source_backups order by id",
        )
      ).rows,
    ).toEqual(backups);
    for (const row of await db.select().from(schema.projectTemplateVersions))
      expect(templateSource(row.id, row.sourceRef)).toBeDefined();
    await expect(
      db.$client.query(
        "update project_template_versions set source_ref = 'forged' where template_key='app'",
      ),
    ).rejects.toThrow(/immutable/);
  } finally {
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(previous, { recursive: true, force: true });
  }
});
