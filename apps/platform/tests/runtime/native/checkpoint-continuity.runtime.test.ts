import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, inject, it } from "vitest";
import {
  createWorkspaceCoordinator,
  type SourceGenerationLease,
  withProjectLease,
} from "../../../src/ide/coordinator-client.js";
import { DevelopmentCheckpointService } from "../../../src/ide/development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "../../../src/ide/development-checkpoints.js";
import { projectOperations } from "../../../src/ide/project-operation.js";
import { WorkspaceSourceService } from "../../../src/ide/workspace-source.js";
import { BASIC_VERSION_ID } from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "../../../src/sandbox/development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "../../../src/sandbox/development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import { applyLocalD1Migrations } from "../../../src/sandbox/local-d1.js";
import { LOCAL_D1_PERSIST_PATH } from "../../../src/sandbox/native-io.js";
import { runCommand } from "../../../src/sandbox/processes.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import {
  testDatabaseConfig,
  testDatabaseMigration,
} from "../../support/basic-application.js";
import { nativePhase } from "./phase-fixture.js";

let pending: Promise<void> | undefined;
let fixtureSignal: AbortSignal;
beforeEach(({ signal }) => {
  if (pending) throw Error("Previous checkpoint fixture has not settled");
  fixtureSignal = signal;
});
afterEach(async () => {
  await pending;
});
it.each([false, true])(
  "pairs actual B source/Working D1 with warm staged-history=%s",
  async (staged) => {
    const signal = fixtureSignal;
    const execution = (async () => {
      const db = createDb({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      });
      const projectId = newUuidV7(),
        workspaceId = newUuidV7();
      const compute = env.PROJECT_SANDBOX.getByName(projectId);
      const sources = new WorkspaceSourceService(db);
      const runtime = new CloudflareWorkspaceRuntime(
        env,
        undefined,
        undefined,
        undefined,
        createDevelopmentDbRecovery(db, env),
      );
      const ledger = new DevelopmentCheckpointLedger(db);
      const capture = createCheckpointSourceCapability(db, env);
      let coverageWrites = 0;
      let coverageInspections = 0;
      capture.runtime = new CloudflareWorkspaceRuntime(
        env,
        (bindings, id) =>
          new Proxy(getProjectSandbox(bindings, id), {
            get(target, property) {
              if (property === "coverCheckpointContinuity")
                return async (
                  ...args: Parameters<typeof target.coverCheckpointContinuity>
                ) => {
                  coverageWrites++;
                  const result = await target.coverCheckpointContinuity(
                    ...args,
                  );
                  if (coverageWrites === 1)
                    throw Error("owned B coverage reply lost after commit");
                  return result;
                };
              if (property === "inspectCheckpointCoverage")
                return (
                  ...args: Parameters<typeof target.inspectCheckpointCoverage>
                ) => {
                  coverageInspections++;
                  return target.inspectCheckpointCoverage(...args);
                };
              const value = Reflect.get(target, property);
              return typeof value === "function" ? value.bind(target) : value;
            },
          }),
      );
      const service = new DevelopmentCheckpointService(
        runtime,
        createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
        ledger,
        sources,
        createDevelopmentDbSnapshotService(db, env),
        capture,
      );
      const source = async () => {
        const selected = await sources.template(projectId),
          checkpoint = await sources.currentCheckpoint(projectId);
        return {
          ...selected,
          template: {
            ...selected.template,
            bootstrapAllowed: checkpoint === null,
          },
          ...(checkpoint ? { checkpoint } : {}),
        };
      };
      const owned = <T>(action: (lease: SourceGenerationLease) => Promise<T>) =>
        withProjectLease(env.PROJECT_COORDINATOR, projectId, async (lease) => {
          signal.throwIfAborted();
          const sandbox = getProjectSandbox(env, projectId);
          const selected = (await sandbox.sourceContinuityRequiresBaseline(
            Date.now() + 30_000,
          ))
            ? await source()
            : await sources.template(projectId);
          await sandbox.admitSourceContinuity(
            selected.template.continuityBootstrapAllowed === true &&
              selected.template.bootstrapAllowed,
            selected.checkpoint
              ? {
                  ...selected.checkpoint.record,
                  commitSha: selected.checkpoint.commitSha,
                  checkpointId: selected.checkpoint.checkpointId,
                }
              : null,
            Date.now() + 30_000,
          );
          const operation = projectOperations.getStore();
          if (!operation) throw Error("Missing fixture admission");
          await sandbox.holdWork(
            operation.token,
            Date.now() + DEFAULT_RUNTIME_CONFIG.operations.checkpointTimeoutMs,
          );
          try {
            const result = await action(lease);
            signal.throwIfAborted();
            return result;
          } finally {
            await sandbox.releaseWork(operation.token);
          }
        });
      const checkpoint = (reason: "automatic" | "manual" = "automatic") =>
        owned((lease) =>
          new DevelopmentCheckpointService(
            runtime,
            { withProjectLease: async (_id, action) => action(lease) },
            ledger,
            sources,
            createDevelopmentDbSnapshotService(db, env),
            capture,
          ).checkpoint({ projectId, intentId: newUuidV7(), reason }),
        );
      const sql = async (query: string) => {
        const result = await runCommand(
          getProjectSandbox(env, projectId),
          [
            "pnpm",
            "exec",
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
            `--command=${query}`,
            "--json",
          ],
          { deadline: new OperationDeadline(60_000), maxOutputBytes: 4096 },
        );
        expect(result).toMatchObject({
          exit_code: 0,
          execution_outcome: "completed",
        });
        return result.stdout;
      };
      const lose = () =>
        runInDurableObject(compute, async (_instance, state) => {
          if (!state.container) throw Error("Missing owned container");
          await state.container.destroy();
        });
      try {
        await db
          .insert(schema.workspaces)
          .values({ id: workspaceId, name: "Continuity", slug: workspaceId });
        await db.insert(schema.projects).values({
          id: projectId,
          workspaceId,
          name: "Continuity",
          slug: "continuity",
          databaseEnabled: true,
          templateVersionId: BASIC_VERSION_ID,
          sourceContinuityBootstrap: true,
        });
        await owned(async () => {
          const sandbox = getProjectSandbox(env, projectId),
            deadline = new OperationDeadline(180_000);
          await nativePhase("continuity.initial_source", async () =>
            new WorkspaceManager().prepare(sandbox, await source(), {
              dependencies: true,
              deadline,
            }),
          );
          for (const [path, text] of Object.entries({
            "wrangler.jsonc": JSON.stringify(testDatabaseConfig),
            "migrations/0000_notes.sql": testDatabaseMigration,
            tracked: "A",
            deleted: "delete-A",
          }))
            await sandbox.writeSource(
              `/workspace/project/${path}`,
              new TextEncoder().encode(text),
              deadline.deadlineMs,
            );
          await applyLocalD1Migrations(sandbox, deadline);
          await sql("INSERT INTO notes(text) VALUES ('A sentinel')");
          const committed = await runCommand(
            sandbox,
            [
              "sh",
              "-ec",
              "git add -A; git -c user.name=Proof -c user.email=proof@example.invalid commit -m 'A fixture'",
            ],
            { deadline, maxOutputBytes: 1024 },
          );
          expect(committed).toMatchObject({
            exit_code: 0,
            execution_outcome: "completed",
          });
        });
        if (staged) {
          await nativePhase("continuity.stage_unfinished_A", () =>
            owned(async () => {
              const intentId = newUuidV7(),
                deadline = new OperationDeadline(120_000);
              const artifact = await capture.runtime.captureSource(
                projectId,
                intentId,
                "A staged",
                deadline,
              );
              const backup = await capture.backups.register(
                projectId,
                intentId,
                artifact.commit_sha,
                artifact.record,
              );
              const snapshot = await createDevelopmentDbSnapshotService(
                db,
                env,
              ).create(projectId, deadline);
              await ledger.stage(
                projectId,
                backup.id,
                snapshot.id,
                "automatic",
              );
            }),
          );
          await expect(
            ledger.currentForHydration(projectId),
          ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
        }
        await owned(async () => {
          const sandbox = getProjectSandbox(env, projectId);
          await sandbox.writeSource(
            "/workspace/project/tracked",
            new TextEncoder().encode("B"),
            Date.now() + 10_000,
          );
          await sandbox.writeSource(
            "/workspace/project/added",
            new TextEncoder().encode("B added"),
            Date.now() + 10_000,
          );
          await runtime.exec(projectId, await sources.template(projectId), [
            "rm",
            "deleted",
          ]);
          await sql("UPDATE notes SET text='B sentinel'");
        });
        const b = await nativePhase("continuity.save_B", () => checkpoint());
        expect(coverageWrites).toBe(1);
        expect(coverageInspections).toBe(1);
        const ready = await ledger.currentForHydration(projectId);
        expect(ready?.snapshotId).toBeTruthy();
        if (!ready?.snapshotId) throw Error("Missing B pair");
        const [snapshot] = await db
          .select()
          .from(schema.developmentDbSnapshots)
          .where(eq(schema.developmentDbSnapshots.id, ready.snapshotId));
        if (!snapshot) throw Error("Missing snapshot");
        expect(
          await (
            await env.DEVELOPMENT_DB_SNAPSHOTS.get(snapshot.objectKey)
          )?.text(),
        ).toContain("B sentinel");
        if (staged) {
          expect(
            await db
              .select()
              .from(schema.developmentCheckpoints)
              .where(eq(schema.developmentCheckpoints.projectId, projectId)),
          ).toHaveLength(2);
          expect((await ledger.currentForHydration(projectId))?.id).toBe(
            ready.id,
          );
          expect(
            new TextDecoder().decode(
              (await owned(() =>
                getProjectSandbox(env, projectId).readSource(
                  "/workspace/project/tracked",
                  1024,
                  Date.now() + 10_000,
                ),
              )) ?? new Uint8Array(),
            ),
          ).toBe("B");
          return;
        }
        await nativePhase("continuity.physical_loss", lose);
        await owned(async () => {
          const selected = await source();
          expect(selected.checkpoint?.commitSha).toBe(b.commit_sha);
          signal.throwIfAborted();
          expect(
            new TextDecoder().decode(
              (await nativePhase("continuity.cold_source_D1_recovery", () =>
                runtime.readFile(projectId, selected, "tracked"),
              )) ?? new Uint8Array(),
            ),
          ).toBe("B");
          signal.throwIfAborted();
          const sandbox = getProjectSandbox(env, projectId);
          expect(
            new TextDecoder().decode(
              (await sandbox.readSource(
                "/workspace/project/added",
                1024,
                Date.now() + 10_000,
              )) ?? new Uint8Array(),
            ),
          ).toBe("B added");
          expect(
            await sandbox.readSource(
              "/workspace/project/deleted",
              1024,
              Date.now() + 10_000,
            ),
          ).toBeNull();
          expect(await sql("SELECT text FROM notes")).toContain("B sentinel");
          await sandbox.writeSource(
            "/workspace/project/tracked",
            new TextEncoder().encode("C unsaved"),
            Date.now() + 10_000,
          );
          await sql("UPDATE notes SET text='C unsaved sentinel'");
        });
        await nativePhase("continuity.physical_loss", lose);
        await expect(
          service.checkpoint({
            projectId,
            intentId: newUuidV7(),
            reason: "manual",
          }),
        ).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
        });
        expect((await ledger.currentForHydration(projectId))?.id).toBe(
          ready.id,
        );
        const [project] = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId));
        expect(project?.desiredDeploymentId).toBeNull();
        expect(
          await db
            .select()
            .from(schema.developmentCheckpoints)
            .where(eq(schema.developmentCheckpoints.projectId, projectId)),
        ).toHaveLength(1);
        expect(await compute.inspectCompute()).toEqual({ status: "cold" });
      } finally {
        await compute.destroyCompute({
          purpose: "cleanup",
          correlationId: crypto.randomUUID(),
        });
        for (const backup of await db
          .select()
          .from(schema.developmentSourceBackups)
          .where(eq(schema.developmentSourceBackups.projectId, projectId)))
          await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
            `development-source/v1/${backup.providerBackupId}.tar.zst`,
          );
        for (const snapshot of await db
          .select()
          .from(schema.developmentDbSnapshots)
          .where(eq(schema.developmentDbSnapshots.projectId, projectId)))
          await env.DEVELOPMENT_DB_SNAPSHOTS.delete(snapshot.objectKey);
        await db
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, workspaceId));
        await runInDurableObject(
          env.PROJECT_MAINTENANCE.getByName(projectId),
          async (_instance, state) => {
            await state.storage.deleteAll();
            await state.storage.deleteAlarm();
          },
        );
        await db.$client.end();
      }
    })();
    pending = execution;
    try {
      await execution;
    } finally {
      pending = undefined;
    }
  },
  180_000,
);
