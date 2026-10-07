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
  APP_VERSION_ID,
  STARTER_VERSION_ID,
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
    await migrate(db, { migrationsFolder });
    expect(
      (await db.select().from(schema.projects)).map(
        (row) => row.accountsEnabled,
      ),
    ).toEqual([false, false]);
    const retained = await db.select().from(schema.projectTemplateVersions);
    expect(
      retained
        .map((row) => [row.templateKey, row.version, row.accountsEnabled])
        .sort(),
    ).toEqual([
      ["app", "1", true],
      ["starter", "1", false],
      ["starter", "2", false],
    ]);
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
    const starter = await service.create(actor, {
      name: "No Accounts starter",
      template: "starter",
    });
    const [starterRow] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, parseProjectId(starter.id)));
    expect(starterRow?.accountsEnabled).toBe(false);
    const sources = new WorkspaceSourceService(db);
    expect(
      (await sources.template(parseProjectId(created.id))).accountsEnabled,
    ).toBe(true);
    expect(
      (await sources.template(parseProjectId(starter.id))).accountsEnabled,
    ).toBe(false);
    // Catalog pointer changes cannot recopy capability onto an admitted Project.
    await db
      .update(schema.projectTemplates)
      .set({ activeVersionId: STARTER_VERSION_ID })
      .where(eq(schema.projectTemplates.key, "starter"));
    expect((await service.create(actor, input)).id).toBe(created.id);
    expect(
      (
        await service.create(actor, {
          name: "No Accounts starter",
          template: "starter",
        })
      ).id,
    ).toBe(starter.id);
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
    // Future beta families are absent today; default admission metadata is false.
    for (const key of ["basic", "website", "game"]) {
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
