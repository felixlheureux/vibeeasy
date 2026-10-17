import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { is, sql } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { expect, inject, it } from "vitest";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
  GAME_SOURCE_REF,
  GAME_VERSION_ID,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "../../src/projects/templates/registry.js";

function committedMigrations() {
  const migrationFolder = new URL(
    "../../../../packages/db/migrations/",
    import.meta.url,
  );
  const journal: unknown = JSON.parse(
    readFileSync(new URL("meta/_journal.json", migrationFolder), "utf8"),
  );
  if (
    !journal ||
    typeof journal !== "object" ||
    !("entries" in journal) ||
    !Array.isArray(journal.entries) ||
    !("version" in journal) ||
    journal.version !== "7" ||
    !("dialect" in journal) ||
    journal.dialect !== "postgresql" ||
    journal.entries.length === 0
  ) {
    throw new Error("Invalid committed PostgreSQL migration journal header");
  }
  const seenTags = new Set<string>();
  let previousWhen = 0;
  return journal.entries.map((entry: unknown, index: number) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !("idx" in entry) ||
      entry.idx !== index ||
      !("version" in entry) ||
      entry.version !== journal.version ||
      !("tag" in entry) ||
      typeof entry.tag !== "string" ||
      !new RegExp(`^${String(index).padStart(4, "0")}_[a-z0-9_]+$`).test(
        entry.tag,
      ) ||
      seenTags.has(entry.tag) ||
      !("when" in entry) ||
      typeof entry.when !== "number" ||
      !Number.isSafeInteger(entry.when) ||
      entry.when <= previousWhen ||
      !("breakpoints" in entry) ||
      typeof entry.breakpoints !== "boolean"
    ) {
      throw new Error(
        `Invalid committed PostgreSQL migration journal entry ${index}`,
      );
    }
    seenTags.add(entry.tag);
    previousWhen = entry.when;
    // The pinned Drizzle migrator hashes each entire SQL file and stores its journal timestamp.
    const sqlFile = readFileSync(new URL(`${entry.tag}.sql`, migrationFolder));
    return {
      tag: entry.tag,
      created_at: String(entry.when),
      hash: createHash("sha256").update(sqlFile).digest("hex"),
    };
  });
}

it("applies the committed baseline and production database/migration, release-intent, build-artifact candidate provenance and activation intent changes to fresh PostgreSQL 18", async () => {
  const dbHandle = await createConnectedDatabase({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  const db = dbHandle.db;
  try {
    const version = await db.execute(sql`show server_version_num`);
    expect(Number(version.rows[0]?.server_version_num)).toBeGreaterThanOrEqual(
      180000,
    );
    expect(Number(version.rows[0]?.server_version_num)).toBeLessThan(190000);

    const expectedMigrations = committedMigrations();
    const migrations = await db.execute(sql`
      select hash, created_at from drizzle.__drizzle_migrations order by created_at, id
    `);
    expect(migrations.rows).toHaveLength(expectedMigrations.length);
    for (const [index, expected] of expectedMigrations.entries()) {
      expect(migrations.rows[index]?.created_at, expected.tag).toBe(
        expected.created_at,
      );
      expect(migrations.rows[index]?.hash, expected.tag).toBe(expected.hash);
    }
    const expectedTables = Object.values(schema)
      .filter((value) => is(value, PgTable))
      .map((table) => getTableConfig(table));
    const columns = await db.execute(sql`
      select table_name, column_name, is_nullable from information_schema.columns
      where table_schema = 'public' order by table_name, column_name
    `);
    expect(columns.rows).toEqual(
      expectedTables
        .flatMap((table) =>
          table.columns.map((column) => ({
            table_name: table.name,
            column_name: column.name,
            is_nullable: column.notNull ? "NO" : "YES",
          })),
        )
        .sort(
          (a, b) =>
            a.table_name.localeCompare(b.table_name) ||
            a.column_name.localeCompare(b.column_name),
        ),
    );
    const columnRows = (tableName: string, names: string[]) =>
      columns.rows
        .filter(
          (row) =>
            row.table_name === tableName &&
            names.includes(String(row.column_name)),
        )
        .map((row) => ({
          column_name: row.column_name,
          is_nullable: row.is_nullable,
        }));
    expect(columnRows("deployments", ["worker_name"])).toEqual([]);
    const indexes = await db.execute(sql`
      select indexname from pg_indexes where schemaname = 'public'
    `);
    const installedIndexes = new Set(indexes.rows.map((row) => row.indexname));
    const identifierLimit = await db.execute(sql`show max_identifier_length`);
    // PostgreSQL truncates generated constraint identifiers to its byte limit.
    const postgresName = (name: string) =>
      Buffer.from(name)
        .subarray(0, Number(identifierLimit.rows[0]?.max_identifier_length))
        .toString("utf8");
    const constraints = await db.execute(sql`
      select r.relname as table_name, c.conname, pg_get_constraintdef(c.oid) as definition
      from pg_constraint c
      join pg_class r on r.oid = c.conrelid
      join pg_namespace n on n.oid = r.relnamespace
      where n.nspname = 'public'
        and r.relname in (${sql.join(
          expectedTables.map((table) => sql`${table.name}`),
          sql`, `,
        )})
    `);
    const constraintsByTable = new Map<string, Map<string, string>>();
    for (const row of constraints.rows) {
      const tableName = String(row.table_name);
      const names =
        constraintsByTable.get(tableName) ?? new Map<string, string>();
      names.set(String(row.conname), String(row.definition));
      constraintsByTable.set(tableName, names);
    }
    for (const table of expectedTables) {
      for (const index of table.indexes)
        expect(installedIndexes.has(index.config.name)).toBe(true);
      const installedConstraints =
        constraintsByTable.get(table.name) ?? new Map();
      for (const fk of table.foreignKeys)
        expect(
          installedConstraints.has(postgresName(fk.getName())),
          fk.getName(),
        ).toBe(true);
      for (const check of table.checks)
        expect(
          installedConstraints.has(postgresName(check.name)),
          check.name,
        ).toBe(true);
      for (const unique of table.uniqueConstraints)
        expect(
          installedConstraints.has(postgresName(unique.getName())),
          unique.getName(),
        ).toBe(true);
    }
    expect(
      columns.rows.some(
        (row) => row.table_name === "development_source_backups",
      ),
    ).toBe(true);
    expect(
      columnRows("development_checkpoints", [
        "source_sha",
        "source_backup_id",
        "snapshot_id",
      ]),
    ).toEqual([
      { column_name: "snapshot_id", is_nullable: "YES" },
      { column_name: "source_backup_id", is_nullable: "NO" },
    ]);
    expect(
      constraintsByTable
        .get("development_checkpoints")
        ?.get("development_checkpoints_project_source_backup_fk"),
    ).toBe(
      "FOREIGN KEY (project_id, source_backup_id) REFERENCES development_source_backups(project_id, id)",
    );
    expect(columnRows("development_db_snapshots", ["source_sha"])).toEqual([]);
    const tables = await db.execute(
      sql`select to_regclass('public.workspaces') as workspaces, to_regclass('public.projects') as projects, to_regclass('public.project_workspace_snapshots') as project_workspace_snapshots, to_regclass('public.project_template_publications') as project_template_publications, to_regclass('public.apps') as apps, to_regclass('public.deployments') as deployments, to_regclass('public.beta_admissions') as beta_admissions, to_regclass('public.rate_limit') as rate_limit, to_regclass('public.projects_workspace_activity_idx') as activity_index`,
    );
    expect(tables.rows[0]).toMatchObject({
      workspaces: "workspaces",
      projects: "projects",
      project_workspace_snapshots: null,
      project_template_publications: null,
      apps: null,
      deployments: "deployments",
      beta_admissions: "beta_admissions",
      rate_limit: "rate_limit",
      activity_index: "projects_workspace_activity_idx",
    });
    const app = await db.execute(
      sql`select t.key, v.id, v.version, v.source_ref, v.accounts_enabled from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'app'`,
    );
    expect(app.rows[0]).toMatchObject({
      key: "app",
      id: APP_VERSION_ID,
      version: "1",
      source_ref: APP_SOURCE_REF,
      accounts_enabled: true,
    });
    const basic = await db.execute(
      sql`select t.key, v.id, v.version, v.source_ref, v.database_enabled, v.accounts_enabled from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'basic'`,
    );
    expect(basic.rows).toEqual([
      {
        key: "basic",
        id: BASIC_VERSION_ID,
        version: "1",
        source_ref: BASIC_SOURCE_REF,
        database_enabled: false,
        accounts_enabled: false,
      },
    ]);
    const website = await db.execute(
      sql`select t.key, v.id, v.version, v.source_ref, v.database_enabled, v.accounts_enabled from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'website'`,
    );
    expect(website.rows).toEqual([
      {
        key: "website",
        id: WEBSITE_VERSION_ID,
        version: "2",
        source_ref: WEBSITE_SOURCE_REF,
        database_enabled: false,
        accounts_enabled: false,
      },
    ]);
    const game = await db.execute(
      sql`select t.key, v.id, v.version, v.source_ref, v.database_enabled, v.accounts_enabled from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'game'`,
    );
    expect(game.rows).toEqual([
      {
        key: "game",
        id: GAME_VERSION_ID,
        version: "1",
        source_ref: GAME_SOURCE_REF,
        database_enabled: false,
        accounts_enabled: false,
      },
    ]);
    const retired = await db.execute(
      sql`SELECT key FROM project_templates WHERE key = 'starter'`,
    );
    expect(retired.rows).toEqual([]);
    expect(
      (
        await db.execute(
          sql`SELECT id FROM project_template_versions WHERE template_key = 'starter'`,
        )
      ).rows,
    ).toEqual([]);
    expect(columnRows("projects", ["workspace_bootstrap_claimed_at"])).toEqual(
      [],
    );

    await db.execute(
      sql`INSERT INTO project_templates (key) VALUES ('alternate'), ('another')`,
    );
    await db.execute(
      sql`INSERT INTO project_template_versions (id, template_key, version, source_ref, database_enabled) VALUES ('01995b6f-0000-7000-8000-000000000003', 'alternate', '1', 'alternate/1', false)`,
    );
    await db.execute(
      sql`UPDATE project_templates SET active_version_id = '01995b6f-0000-7000-8000-000000000003' WHERE key = 'alternate'`,
    );
    await expect(
      db.execute(
        sql`UPDATE project_templates SET active_version_id = '01995b6f-0000-7000-8000-000000000003' WHERE key = 'another'`,
      ),
    ).rejects.toThrow();
    const [another] = (
      await db.execute(
        sql`SELECT active_version_id FROM project_templates WHERE key = 'another'`,
      )
    ).rows;
    expect(another?.active_version_id).toBeNull();
  } finally {
    await dbHandle.close();
  }
});
