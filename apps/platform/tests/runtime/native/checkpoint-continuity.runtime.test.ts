import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, inject, it } from "vitest";
import type { Env } from "../../../src/env.js";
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
import type { LeaseState } from "../../../src/sandbox/coordinator-lease.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "../../../src/sandbox/development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "../../../src/sandbox/development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import { applyLocalD1Migrations } from "../../../src/sandbox/local-d1.js";
import { execNative } from "../../../src/sandbox/native-exec.js";
import {
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import { LOCAL_D1_PERSIST_PATH } from "../../../src/sandbox/native-io.js";
import { withNativeDeadline } from "../../../src/sandbox/native-process.js";
import { runCommand } from "../../../src/sandbox/processes.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import {
  testDatabaseConfig,
  testDatabaseMigration,
} from "../../support/basic-application.js";
import { nativePhase } from "./phase-fixture.js";

const env = bindings as Env;
let pending: Promise<void> | undefined;
let fixtureSignal: AbortSignal;
beforeEach(({ signal }) => {
  if (pending) throw Error("Previous checkpoint fixture has not settled");
  fixtureSignal = signal;
});
afterEach(async () => {
  await pending;
});
it.each([
  { staged: false, database: true, completion: "normal" },
  { staged: true, database: true, completion: "normal" },
  { staged: false, database: false, completion: "reply_lost" },
  { staged: false, database: false, completion: "request_lost" },
  { staged: false, database: false, completion: "expired" },
  { staged: false, database: true, completion: "request_lost" },
])(
  "pairs actual B source with staged=$staged database=$database completion=$completion",
  async ({ staged, database, completion }) => {
    const signal = fixtureSignal;
    const execution = (async () => {
      const dbHandle = await createConnectedDatabase({
        HYPERDRIVE: { connectionString: inject("databaseUrl") },
      });
      const db = dbHandle.db;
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
      let leaseNamespace = env.PROJECT_COORDINATOR;
      const owned = <T>(action: (lease: SourceGenerationLease) => Promise<T>) =>
        withProjectLease(leaseNamespace, projectId, async (lease) => {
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
      const checkpoint = (
        reason: "automatic" | "manual" = "automatic",
        intentId = newUuidV7(),
      ) =>
        owned((lease) =>
          new DevelopmentCheckpointService(
            runtime,
            { withProjectLease: async (_id, action) => action(lease) },
            ledger,
            sources,
            createDevelopmentDbSnapshotService(db, env),
            capture,
          ).checkpoint({ projectId, intentId, reason }),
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
          databaseEnabled: database,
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
            ...(database
              ? {
                  "wrangler.jsonc": JSON.stringify(testDatabaseConfig),
                  "migrations/0000_notes.sql": testDatabaseMigration,
                }
              : {}),
            tracked: "A",
            deleted: "delete-A",
            ...(completion !== "normal"
              ? {
                  "src/client/App.tsx":
                    "export default function App() { return <main>A soundboard fixture</main>; }",
                }
              : {}),
          }))
            await sandbox.writeSource(
              `/workspace/project/${path}`,
              new TextEncoder().encode(text),
              deadline.deadlineMs,
            );
          if (database) {
            await applyLocalD1Migrations(sandbox, deadline);
            await sql("INSERT INTO notes(text) VALUES ('A sentinel')");
          }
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
        const aIntent = newUuidV7();
        const a =
          completion === "normal"
            ? null
            : await checkpoint("automatic", aIntent);
        let completionOwner: { token: string; epoch: number } | undefined;
        let releaseAttempts = 0;
        let actionExecutions = 0;
        if (completion !== "normal") {
          // Drop only the completion request/reply; actual native writes and
          // actual coordinator settlement remain production implementations.
          leaseNamespace = {
            idFromName: (name: string) =>
              env.PROJECT_COORDINATOR.idFromName(name),
            get: () =>
              new Proxy(env.PROJECT_COORDINATOR.getByName(projectId), {
                get(target, property) {
                  if (property === "release")
                    return async (token: string, epoch: number) => {
                      completionOwner = { token, epoch };
                      releaseAttempts++;
                      if (completion === "request_lost")
                        throw Error("owned completion request lost");
                      if (completion === "expired")
                        await runInDurableObject(
                          target,
                          async (_instance, state) => {
                            const lease =
                              await state.storage.get<LeaseState>(
                                "lease-queue",
                              );
                            if (!lease?.active)
                              throw Error("Missing owned lease");
                            lease.active.expiresAt = 0;
                            await state.storage.put("lease-queue", lease);
                          },
                        );
                      const accepted = await target.release(token, epoch);
                      if (completion === "reply_lost") {
                        await evictDurableObject(target);
                        throw Error("owned committed completion reply lost");
                      }
                      return accepted;
                    };
                  return (...args: unknown[]) =>
                    Reflect.get(target, property)(...args);
                },
              }),
          } as never;
        }
        const writeB = owned(async () => {
          actionExecutions++;
          const sandbox = getProjectSandbox(env, projectId);
          if (completion !== "normal")
            await sandbox.writeSource(
              "/workspace/project/src/client/App.tsx",
              new TextEncoder().encode(
                'export default function App() { return <main>B visual customizer<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" /></svg></main>; }',
              ),
              Date.now() + 10_000,
            );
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
          if (database) await sql("UPDATE notes SET text='B sentinel'");
        });
        if (completion === "request_lost" || completion === "expired")
          await expect(writeB).rejects.toMatchObject({
            code: "workspace.outcome_unknown",
          });
        else await writeB;
        leaseNamespace = env.PROJECT_COORDINATOR;
        expect(actionExecutions).toBe(1);
        if (completion !== "normal") expect(releaseAttempts).toBe(1);
        if (completion === "request_lost" || completion === "expired") {
          if (!completionOwner || !a)
            throw Error("Missing A/completion evidence");
          const authority = env.PROJECT_COORDINATOR.getByName(projectId);
          // Deterministic revocation replaces waiting for expiry, without
          // clearing native participation or durable effects.
          if (completion === "request_lost")
            await authority.revoke(completionOwner.token);
          await evictDurableObject(authority);
          await expect(
            service.checkpoint({
              projectId,
              intentId: newUuidV7(),
              reason: "manual",
            }),
          ).rejects.toMatchObject({ code: "workspace.recovery_required" });
          expect((await sources.currentCheckpoint(projectId))?.commitSha).toBe(
            a.commit_sha,
          );
          expect(await compute.inspectDestruction()).toBeNull();
          expect(
            await compute.perform(completionOwner.token, "writeSource", [
              "/workspace/project/tracked",
              new TextEncoder().encode("stale A"),
              Date.now() + 10_000,
            ]),
          ).toEqual({ kind: "ownership_revoked" });
          // Operator inspection of this owned native instance is read-only;
          // bypass no application admission and never restore/restart it.
          await runInDurableObject(compute, async (_instance, state) => {
            if (!state.container)
              throw Error("Missing preserved native instance");
            // This operator inspection is finite. Use the same bounded drain
            // as admitted reads so local Docker cannot deadlock on stderr.
            const files = nativeFiles(state.container, 1024);
            await withNativeDeadline(Date.now() + 10_000, async (signal) => {
              expect(
                new TextDecoder().decode(
                  (await readNativeFile(
                    files,
                    "/workspace/project/tracked",
                    1024,
                    signal,
                  )) ?? undefined,
                ),
              ).toBe("B");
              expect(
                new TextDecoder().decode(
                  (await readNativeFile(
                    files,
                    "/workspace/project/added",
                    1024,
                    signal,
                  )) ?? undefined,
                ),
              ).toBe("B added");
              expect(
                await readNativeFile(
                  files,
                  "/workspace/project/deleted",
                  1024,
                  signal,
                ),
              ).toBeNull();
              expect(
                new TextDecoder().decode(
                  (await readNativeFile(
                    files,
                    "/workspace/project/src/client/App.tsx",
                    1024,
                    signal,
                  )) ?? undefined,
                ),
              ).toContain("B visual customizer");
              if (database) {
                const observation = await execNative(
                  state.container as Container,
                  [
                    "node",
                    "-e",
                    "const f=require('node:fs'),{DatabaseSync}=require('node:sqlite');function find(p){for(const x of f.readdirSync(p,{withFileTypes:true})){const q=p+'/'+x.name;if(x.isDirectory())find(q);else if(x.name.endsWith('.sqlite')&&x.name!=='metadata.sqlite'){const d=new DatabaseSync(q,{readOnly:true});try{for(const r of d.prepare('select text from notes limit 2').all())console.log(r.text)}catch{}finally{d.close()}}}}find('/workspace/.vibeeasy/d1');",
                  ],
                  {
                    cwd: "/workspace",
                    stdout: "pipe",
                    stderr: "ignore",
                    signal,
                  },
                );
                const output = await observation.output();
                expect(output.exitCode).toBe(0);
                expect(new TextDecoder().decode(output.stdout)).toContain(
                  "B sentinel",
                );
              }
            });
          });
          expect(
            await db
              .select()
              .from(schema.developmentCheckpoints)
              .where(eq(schema.developmentCheckpoints.projectId, projectId)),
          ).toHaveLength(1);
          expect(
            await db
              .select()
              .from(schema.deployments)
              .where(eq(schema.deployments.projectId, projectId)),
          ).toHaveLength(0);
          return;
        }
        const bIntent = newUuidV7();
        const b = await nativePhase("continuity.save_B", () =>
          checkpoint("automatic", bIntent),
        );
        expect(coverageWrites).toBe(a ? 2 : 1);
        expect(coverageInspections).toBe(1);
        const ready = await ledger.currentForHydration(projectId);
        if (!ready) throw Error("Missing B checkpoint");
        if (database) {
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
        } else expect(ready?.snapshotId).toBeNull();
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
          if (database)
            expect(await sql("SELECT text FROM notes")).toContain("B sentinel");
          if (completion === "reply_lost") {
            await sandbox.writeSource(
              "/workspace/project/tracked",
              new TextEncoder().encode("C saved"),
              Date.now() + 10_000,
            );
          }
        });
        let current = ready;
        if (completion === "reply_lost") {
          const c = await checkpoint("manual");
          const savedC = await ledger.currentForHydration(projectId);
          if (!savedC) throw Error("Missing C checkpoint");
          current = savedC;
          expect((await sources.currentCheckpoint(projectId))?.commitSha).toBe(
            c.commit_sha,
          );
          expect(c.commit_sha).not.toBe(b.commit_sha);
          expect((await checkpoint("automatic", aIntent)).commit_sha).toBe(
            a?.commit_sha,
          );
          expect((await checkpoint("automatic", bIntent)).commit_sha).toBe(
            b.commit_sha,
          );
          expect((await ledger.currentForHydration(projectId))?.id).toBe(
            current?.id,
          );
          if (!completionOwner) throw Error("Missing completed B owner");
          expect(
            await env.PROJECT_COORDINATOR.getByName(projectId).release(
              completionOwner.token,
              completionOwner.epoch,
            ),
          ).toBe(false);
        }
        await owned(async () => {
          const sandbox = getProjectSandbox(env, projectId);
          await sandbox.writeSource(
            "/workspace/project/tracked",
            new TextEncoder().encode("C unsaved"),
            Date.now() + 10_000,
          );
          if (database) await sql("UPDATE notes SET text='C unsaved sentinel'");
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
          current?.id,
        );
        const [project] = await db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId));
        if (completion === "reply_lost") {
          expect(project?.desiredDeploymentId).toBeTruthy();
          if (!project?.desiredDeploymentId)
            throw Error("Missing C release intent");
          const [deployment] = await db
            .select()
            .from(schema.deployments)
            .where(eq(schema.deployments.id, project.desiredDeploymentId));
          expect(deployment?.sourceCheckpointId).toBe(current?.id);
        } else expect(project?.desiredDeploymentId).toBeNull();
        expect(
          await db
            .select()
            .from(schema.developmentCheckpoints)
            .where(eq(schema.developmentCheckpoints.projectId, projectId)),
        ).toHaveLength(completion === "reply_lost" ? 3 : 1);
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
        await dbHandle.close();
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
