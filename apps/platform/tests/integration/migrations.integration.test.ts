import { createDb } from "@vibeeasy/db";
import { sql } from "drizzle-orm";
import { expect, inject, it } from "vitest";
import { STARTER_SOURCE_REF } from "../../src/projects/templates/registry.js";

it("applies the full committed migration chain to fresh PostgreSQL 18", async () => {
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
    expect(migrations.rows[0]?.count).toBe(12);
    const sourceBackups = await db.execute(
      sql`select to_regclass('public.development_source_backups') as source_backups`,
    );
    expect(sourceBackups.rows[0]?.source_backups).toBe(
      "development_source_backups",
    );
    const checkpointSourceColumns = await db.execute(
      sql`select column_name, is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'development_checkpoints' and column_name in ('source_sha', 'source_backup_id') order by column_name`,
    );
    expect(checkpointSourceColumns.rows).toEqual([
      { column_name: "source_backup_id", is_nullable: "YES" },
      { column_name: "source_sha", is_nullable: "YES" },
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
    const starter = await db.execute(
      sql`select t.key, v.version, v.source_repository, v.source_ref from project_templates t join project_template_versions v on v.id = t.active_version_id where t.key = 'starter'`,
    );
    expect(starter.rows[0]).toMatchObject({
      key: "starter",
      version: "1",
      source_repository: "vibeeasy/starter", // Temporary legacy column.
      source_ref: STARTER_SOURCE_REF,
    });
    const bootstrapColumn = await db.execute(
      sql`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'workspace_bootstrap_claimed_at'`,
    );
    expect(bootstrapColumn.rows).toHaveLength(0);

    await db.execute(
      sql`INSERT INTO project_templates (key) VALUES ('alternate'), ('another')`,
    );
    await db.execute(
      sql`INSERT INTO project_template_versions (id, template_key, version, source_repository) VALUES ('01995b6f-0000-7000-8000-000000000002', 'alternate', '1', 'vibeeasy/alternate')`,
    );
    await db.execute(
      sql`UPDATE project_templates SET active_version_id = '01995b6f-0000-7000-8000-000000000002' WHERE key = 'alternate'`,
    );
    await expect(
      db.execute(
        sql`UPDATE project_templates SET active_version_id = '01995b6f-0000-7000-8000-000000000002' WHERE key = 'another'`,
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
