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
import { fileURLToPath, URL } from "node:url";
import {
  formatProjectId,
  newUuidV7,
  ProjectsListRestResponseSchema,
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
import { Hono } from "hono";
import { expect, inject, it } from "vitest";
import { productionD1Name } from "../../src/deployments/production-database.js";
import type { AppBindings } from "../../src/http/context.js";
import { createProjectsHttp } from "../../src/projects/http.js";
import { ProjectsService } from "../../src/projects/service.js";
import { createIsolatedDatabase } from "./support/isolated-database.js";

it("migrates ordinary and formerly archived Projects without changing owned data or replaying terminal releases", async () => {
  const folder = fileURLToPath(
    new URL("../../../../packages/db/migrations", import.meta.url),
  );
  const prior = await mkdtemp(join(tmpdir(), "vibeeasy-516-migrations-"));
  let fixture: Awaited<ReturnType<typeof createIsolatedDatabase>> | undefined;
  let db: Database | undefined;
  let dbHandle: ConnectedDatabaseHandle | undefined;
  try {
    const journal = JSON.parse(
      await readFile(join(folder, "meta/_journal.json"), "utf8"),
    );
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx < 31,
    );
    await mkdir(join(prior, "meta"));
    await writeFile(join(prior, "meta/_journal.json"), JSON.stringify(journal));
    await Promise.all(
      journal.entries.map(({ tag }: { tag: string }) =>
        copyFile(join(folder, `${tag}.sql`), join(prior, `${tag}.sql`)),
      ),
    );
    fixture = await createIsolatedDatabase(inject("databaseUrl"), prior);
    dbHandle = await createConnectedDatabase(fixture.databaseUrl);
    db = dbHandle.db;
    const workspaceId = newUuidV7();
    const actor = { userId: newUuidV7() };
    await db.insert(schema.user).values({
      id: actor.userId,
      name: "Migration owner",
      email: `${actor.userId}@example.invalid`,
    });
    await db
      .insert(schema.workspaces)
      .values({ id: workspaceId, name: "Preserved", slug: workspaceId });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: actor.userId, role: "owner" });
    const ids = [newUuidV7(), newUuidV7()] as const;
    for (const [index, id] of ids.entries()) {
      await db.$client.query(
        "insert into projects (id, workspace_id, name, slug, database_enabled) values ($1, $2, $3, $4, true)",
        [id, workspaceId, `Preserved ${index}`, `preserved-${index}`],
      );
      if (index)
        await db.$client.query(
          "update projects set archived_at = now() where id = $1",
          [id],
        );
      const backupId = newUuidV7();
      const snapshotId = newUuidV7();
      await db.insert(schema.developmentDbSnapshots).values({
        id: snapshotId,
        projectId: id,
        objectKey: `516/${snapshotId}`,
        sha256: "c".repeat(64),
        sizeBytes: 10,
        formatVersion: 1,
        status: "ready",
        readyAt: new Date(),
      });
      await db.insert(schema.productionDatabases).values({
        projectId: id,
        accountId: "a".repeat(32),
        name: await productionD1Name(
          parseProjectId(formatProjectId(id)),
          "test",
        ),
        jurisdiction: "none",
        readReplication: "disabled",
        providerId: newUuidV7(),
        readyAt: new Date(),
      });
      const checkpointId = newUuidV7();
      const releaseId = newUuidV7();
      await db.insert(schema.developmentSourceBackups).values({
        id: backupId,
        projectId: id,
        providerBackupId: newUuidV7(),
        dir: "/workspace/project",
        sizeBytes: 10,
        sha256: "a".repeat(64),
        gitCommitSha: "b".repeat(40),
        format: "tar+zstd/1",
      });
      await db.insert(schema.developmentCheckpoints).values({
        snapshotId,
        id: checkpointId,
        projectId: id,
        sourceBackupId: backupId,
        sequence: 1,
        status: "ready",
        readyAt: new Date(),
      });
      await db.insert(schema.deployments).values({
        id: releaseId,
        projectId: id,
        sourceCheckpointId: checkpointId,
        status: "succeeded",
        finishedAt: new Date(),
      });
      const terminalCheckpoint = newUuidV7();
      await db.insert(schema.developmentCheckpoints).values({
        id: terminalCheckpoint,
        projectId: id,
        sourceBackupId: backupId,
        sequence: 2,
        status: "ready",
        readyAt: new Date(),
      });
      await db.insert(schema.deployments).values({
        id: newUuidV7(),
        projectId: id,
        sourceCheckpointId: terminalCheckpoint,
        status: index ? "cancelled" : "failed",
        cancelRequestedAt: index ? new Date() : null,
        finishedAt: new Date(),
      });
      await db
        .update(schema.projects)
        .set({
          currentDevelopmentCheckpointId: checkpointId,
          activeDeploymentId: releaseId,
          desiredDeploymentId: releaseId,
          developmentCheckpointSequence: 2,
        })
        .where(eq(schema.projects.id, id));
    }
    const tables = [
      "projects",
      "workspace_members",
      "production_databases",
      "development_db_snapshots",
      "development_source_backups",
      "development_checkpoints",
      "deployments",
    ];
    const database = db;
    const snapshot = async () => {
      const result = [];
      for (const table of tables)
        result.push(
          (
            await database.$client.query(
              `select to_jsonb(t) - 'archived_at' - 'latest_saved_source_revision_id' - 'active_source_attempt_id' - 'source_writer_epoch' - 'source_save_sequence' as value from ${table} t order by (to_jsonb(t) - 'archived_at' - 'latest_saved_source_revision_id' - 'active_source_attempt_id' - 'source_writer_epoch' - 'source_save_sequence')::text`,
            )
          ).rows,
        );
      return result;
    };
    const foreignKeys = async () =>
      (
        await database.$client.query(
          "select conname, pg_get_constraintdef(oid) as definition from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace and conname not in ('projects_latest_source_same_project_fk', 'projects_active_source_same_project_fk', 'source_revisions_project_id_projects_id_fk', 'source_revision_pins_project_id_projects_id_fk', 'source_revision_pins_project_revision_fk') order by conname",
        )
      ).rows;
    const before = await snapshot();
    const keys = await foreignKeys();
    // Inspect actual catalog dependencies before removal; no CASCADE may hide another owner.
    const dependencies = await db.$client.query(
      `select c.relname from pg_depend d join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid join pg_class c on c.oid = d.objid where a.attrelid = 'projects'::regclass and a.attname = 'archived_at' order by c.relname`,
    );
    expect(dependencies.rows).toEqual([
      { relname: "projects_workspace_active_activity_idx" },
    ]);
    await migrate(db, { migrationsFolder: folder });
    expect(await snapshot()).toEqual(before);
    expect(await foreignKeys()).toEqual(keys);
    expect(
      (
        await db.$client.query(
          "select attname from pg_attribute where attrelid = 'projects'::regclass and attname = 'archived_at' and not attisdropped",
        )
      ).rows,
    ).toEqual([]);
    const index = await db.$client.query(
      "select indexname, indexdef from pg_indexes where tablename = 'projects' and indexname like 'projects_workspace%activity_idx'",
    );
    expect(index.rows).toEqual([
      {
        indexname: "projects_workspace_activity_idx",
        indexdef: expect.stringContaining(
          "(workspace_id, last_activity_at DESC NULLS LAST, id DESC NULLS LAST)",
        ),
      },
    ]);
    expect(index.rows[0]?.indexdef).not.toContain("WHERE");
    const service = new ProjectsService(db, { maxProjectsPerWorkspace: 2 });
    expect(
      (await service.list(actor)).projects.map((p) => p.id).sort(),
    ).toEqual(ids.map(formatProjectId).sort());
    const api = new Hono<AppBindings>();
    api.use("*", async (c, next) => {
      c.set("actor", actor);
      await next();
    });
    api.route("/v1/projects", createProjectsHttp());
    const env = {
      HYPERDRIVE: { connectionString: fixture.databaseUrl },
    } as never;
    const listed = await api.request("/v1/projects", {}, env);
    expect(listed.status).toBe(200);
    expect(
      ProjectsListRestResponseSchema.parse(await listed.json())
        .data.map((p) => p.id)
        .sort(),
    ).toEqual(ids.map(formatProjectId).sort());
    for (const id of ids) {
      const selector = formatProjectId(id);
      expect(
        (await service.search(actor, { query: "Preserved" })).projects.some(
          (p) => p.id === selector,
        ),
      ).toBe(true);
      const project = await service.get(actor, selector);
      expect(await service.getAuthorizedProject(actor, selector)).toMatchObject(
        { id, publicId: selector },
      );
      expect(await service.create(actor, { name: project.name })).toEqual(
        project,
      );
      expect(await service.enableDatabase(actor, selector)).toEqual(project);
      await expect(
        service.getAuthorizedProject({ userId: newUuidV7() }, selector),
      ).rejects.toMatchObject({ code: "workspace.not_found" });
    }
    await expect(
      service.create(actor, { name: "Over capacity" }),
    ).rejects.toMatchObject({ code: "project.quota_exceeded" });
    await expect(
      service.rename(actor, formatProjectId(ids[1]), { name: "Preserved 0" }),
    ).rejects.toMatchObject({ code: "project.slug_conflict" });
    expect(await snapshot()).toEqual(before);
    expect(
      await service.rename(actor, formatProjectId(ids[1]), {
        name: "Usable Project",
      }),
    ).toMatchObject({ id: formatProjectId(ids[1]), name: "Usable Project" });
  } finally {
    await dbHandle?.close();
    await fixture?.dispose();
    await rm(prior, { recursive: true, force: true });
  }
});
