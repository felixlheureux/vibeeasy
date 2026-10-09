import { createDb, schema } from "@vibeeasy/db";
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
  STARTER_SOURCE_REF,
  STARTER_V2_SOURCE_REF,
  STARTER_VERSION_ID,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "../../src/projects/templates/registry.js";

it("applies the committed baseline and production database/migration, release-intent, build-artifact candidate provenance and activation intent changes to fresh PostgreSQL 18", async () => {
  const db = createDb({
    HYPERDRIVE: { connectionString: inject("databaseUrl") },
  });
  try {
    const version = await db.execute(sql`show server_version_num`);
    expect(Number(version.rows[0]?.server_version_num)).toBeGreaterThanOrEqual(
      180000,
    );
    expect(Number(version.rows[0]?.server_version_num)).toBeLessThan(190000);

    const migrations = await db.execute(
      sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
    );
    expect(migrations.rows[0]?.count).toBe(24);
    const legacyColumn = await db.execute(
      sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'deployments' and column_name = 'worker_name'`,
    );
    expect(legacyColumn.rows).toEqual([]);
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
    for (const table of expectedTables) {
      for (const index of table.indexes)
        expect(installedIndexes.has(index.config.name)).toBe(true);
      const constraints = await db.execute(sql`
        select conname from pg_constraint where conrelid = ${table.name}::regclass
      `);
      const installedConstraints = new Set(
        constraints.rows.map((row) => row.conname),
      );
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
    const sourceBackups = await db.execute(
      sql`select to_regclass('public.development_source_backups') as source_backups`,
    );
    expect(sourceBackups.rows[0]?.source_backups).toBe(
      "development_source_backups",
    );
    const checkpointSourceColumns = await db.execute(
      sql`select column_name, is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'development_checkpoints' and column_name in ('source_sha', 'source_backup_id', 'snapshot_id') order by column_name`,
    );
    expect(checkpointSourceColumns.rows).toEqual([
      { column_name: "snapshot_id", is_nullable: "YES" },
      { column_name: "source_backup_id", is_nullable: "NO" },
    ]);
    const sourceForeignKey = await db.execute(
      sql`select pg_get_constraintdef(oid) as definition from pg_constraint where conname = 'development_checkpoints_project_source_backup_fk'`,
    );
    expect(sourceForeignKey.rows[0]?.definition).toBe(
      "FOREIGN KEY (project_id, source_backup_id) REFERENCES development_source_backups(project_id, id)",
    );
    const snapshotSourceColumn = await db.execute(
      sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'development_db_snapshots' and column_name = 'source_sha'`,
    );
    expect(snapshotSourceColumn.rows).toHaveLength(0);
    const tables = await db.execute(
      sql`select to_regclass('public.workspaces') as workspaces, to_regclass('public.projects') as projects, to_regclass('public.project_workspace_snapshots') as project_workspace_snapshots, to_regclass('public.project_template_publications') as project_template_publications, to_regclass('public.apps') as apps, to_regclass('public.deployments') as deployments, to_regclass('public.beta_admissions') as beta_admissions, to_regclass('public.rate_limit') as rate_limit, to_regclass('public.projects_workspace_active_activity_idx') as active_index`,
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
      active_index: "projects_workspace_active_activity_idx",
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
        version: "1",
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
    const starter = await db.execute(
      sql`select t.key, v.version, v.source_ref, v.accounts_enabled from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'starter'`,
    );
    expect(starter.rows[0]).toMatchObject({
      key: "starter",
      version: "2",
      source_ref: STARTER_V2_SOURCE_REF,
    });
    const retained = await db.execute(
      sql`SELECT source_ref FROM project_template_versions WHERE id = ${STARTER_VERSION_ID}`,
    );
    expect(retained.rows[0]?.source_ref).toBe(STARTER_SOURCE_REF);
    const bootstrapColumn = await db.execute(
      sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'workspace_bootstrap_claimed_at'`,
    );
    expect(bootstrapColumn.rows).toHaveLength(0);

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
    await db.$client.end();
  }
});
