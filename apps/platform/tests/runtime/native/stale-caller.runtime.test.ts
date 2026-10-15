import {
  createExecutionContext,
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";
import { createDatabaseScope } from "../../../src/database-scope.js";
import type { Env } from "../../../src/env.js";
import { AdmittedIdeOperations } from "../../../src/ide/admitted-operations.js";
import {
  type SourceGenerationLease,
  withProjectLease,
} from "../../../src/ide/coordinator-client.js";
import { DevelopmentCheckpointService } from "../../../src/ide/development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "../../../src/ide/development-checkpoints.js";
import { WorkspaceSourceService } from "../../../src/ide/workspace-source.js";
import {
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "../../../src/sandbox/development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "../../../src/sandbox/development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import { applyLocalD1Migrations } from "../../../src/sandbox/local-d1.js";
import { createAutomaticCheckpointService } from "../../../src/sandbox/maintenance.js";
import { nativeFiles } from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { WorkspaceOperations } from "../../../src/sandbox/operations.js";
import {
  LOCAL_D1_PERSIST_PATH,
  startDevServer,
} from "../../../src/sandbox/processes.js";
import type { MaintenanceState } from "../../../src/sandbox/project-maintenance.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";
import { SOURCE_BACKUP_STORAGE } from "../../../src/sandbox/source-backups.js";
import {
  PREPARED_STATE_SCHEMA_VERSION,
  RUNTIME_COMPATIBILITY_VERSION,
} from "../../../src/sandbox/workspace.js";
import type {} from "../native-test-config.js";
import { readLocalApplicationJson } from "./local-application.js";
import { nativePhase } from "./phase-fixture.js";

const env = bindings as Env;
const encoder = new TextEncoder();
// Two actual source/D1 captures plus cold application recovery exceeded the old
// 240s harness envelope in isolation. Product/command deadlines remain unchanged;
// post-recovery observation still has its independent 10s cap.
const CHECKPOINT_RECOVERY_FIXTURE_TIMEOUT_MS = 300_000;
const barrier = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
};
const authority = (id: string) => env.PROJECT_COORDINATOR.getByName(id);
const raw = (id: string) => env.PROJECT_SANDBOX.getByName(id);
async function owner(id: string, ticket = crypto.randomUUID()) {
  const lease = await authority(id).acquire(
    ticket,
    0,
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
  );
  if (lease.status !== "acquired")
    throw new Error(`Lease refused: ${lease.status}`);
  return lease;
}
const command = (argv: [string, ...string[]]) => ({
  argv,
  cwd: "/workspace/project",
  env: executionEnvironment(),
  deadlineMs: Date.now() + 20_000,
  maxOutputBytes: 4096,
});
const destroy = (id: string) =>
  raw(id).destroyCompute({
    purpose: "owned_test_reset",
    correlationId: crypto.randomUUID(),
  });

it("rejects paused A's effects and old recovery/cleanup after B and both DOs restart", async () => {
  const id = newUuidV7();
  const entered = barrier(),
    resume = barrier();
  let oldToken!: string;
  let old!: ReturnType<typeof getProjectSandbox>;
  await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
    const prepared = getProjectSandbox(env, id);
    await prepared.mkdir("/workspace/project");
    await prepared.writeSource(
      "/workspace/project/value",
      encoder.encode("A"),
      Date.now() + 10_000,
    );
  });
  const a = withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
    await lease.current();
    old = getProjectSandbox(env, id);
    // A has admitted no native work. Its delayed effects must be rejected even
    // when bookkeeping-only recovery preserves the existing physical runtime.
    // Only test control data is read from the private ownership store.
    await runInDurableObject(authority(id), async (_instance, state) => {
      const ownership = await state.storage.get<{ active: { token: string } }>(
        "lease-queue",
      );
      if (!ownership?.active) throw new Error("lease missing");
      oldToken = ownership.active.token;
    });
    entered.open();
    await resume.wait;
    for (const effect of [
      () =>
        old.writeSource(
          "/workspace/project/value",
          encoder.encode("stale"),
          Date.now() + 10_000,
        ),
      () => old.runCommand(command(["touch", "stale-command"])),
      () => old.ensureCompute(),
      () => old.mkdir("/workspace/project/stale-install"),
      () => old.startRole("semantic", command(["sleep", "30"])),
      () => old.stopRole("dev", Date.now() + 10_000),
      () => old.holdWork(oldToken, Date.now() + 10_000),
      () => old.releaseWork(oldToken),
      () =>
        old.destroyCompute({
          purpose: "cleanup",
          correlationId: crypto.randomUUID(),
        }),
    ])
      await expect(effect()).rejects.toThrow();
    return "obsolete ready response";
  });
  const rejected = expect(a).rejects.toMatchObject({
    code: "workspace.outcome_unknown",
  });
  try {
    await entered.wait;
    await authority(id).revoke(oldToken);
    const recovery = crypto.randomUUID();
    await runInDurableObject(authority(id), async (_instance, state) => {
      await state.storage.put("recycle-identity", recovery);
    });
    const b = await owner(id);
    await raw(id).perform(b.token, "mkdir", ["/workspace/project"]);
    await raw(id).perform(b.token, "writeSource", [
      "/workspace/project/value",
      encoder.encode("B"),
      Date.now() + 10_000,
    ]);
    await raw(id).perform(b.token, "startRole", [
      "dev",
      command(["sleep", "30"]),
    ]);
    await raw(id).perform(b.token, "holdWork", [b.token, Date.now() + 20_000]);
    const generation = await raw(id).inspectGeneration(Date.now() + 10_000);
    await evictDurableObject(authority(id));
    await evictDurableObject(raw(id));
    expect(await raw(id).recycleCompute(recovery)).toBe(false);
    expect(await authority(id).release(oldToken)).toBe(false);
    expect(await authority(id).revoke(oldToken)).toBe(false);
    resume.open();
    await rejected;
    expect(await raw(id).inspectGeneration(Date.now() + 10_000)).toBe(
      generation,
    );
    const value = await raw(id).perform(b.token, "readSource", [
      "/workspace/project/value",
      20,
      Date.now() + 10_000,
    ]);
    expect(new TextDecoder().decode(value as Uint8Array)).toBe("B");
    expect(await raw(id).inspectRole("dev")).toMatchObject({
      state: "running",
      generation,
    });
    await runInDurableObject(raw(id), async (_instance, state) => {
      expect(await state.storage.get("active-work")).toMatchObject({
        token: b.token,
      });
    });
    expect(
      await raw(id).perform(b.token, "exists", [
        "/workspace/project/stale-command",
        Date.now() + 10_000,
      ]),
    ).toEqual({ exists: false });
    await raw(id).perform(b.token, "releaseWork", [b.token]);
    await authority(id).release(b.token);
  } finally {
    resume.open();
    await a.catch(() => {});
    await destroy(id);
  }
});

it("keeps a real admitted native process fenced until exit after A's ownership expires", async () => {
  const id = newUuidV7();
  const a = await owner(id);
  await raw(id).perform(a.token, "mkdir", ["/workspace/project"]);
  const waiting = crypto.randomUUID();
  const call = raw(id).perform(a.token, "runCommand", [
    command([
      "node",
      "-e",
      "const f=require('node:fs');const w=f.watch('/workspace/project',(_,n)=>{if(n==='resume'){f.writeFileSync('/workspace/project/settled','A');w.close();process.exit(0)}});f.writeFileSync('/workspace/project/admitted','ready')",
    ]),
  ]);
  try {
    await expect
      .poll(
        () =>
          runInDurableObject(raw(id), async (_instance, state) => {
            if (!state.container?.running) return false;
            try {
              await nativeFiles(state.container).lstat(
                "/workspace/project/admitted",
              );
              return true;
            } catch {
              return false;
            }
          }),
        { timeout: 10_000 },
      )
      .toBe(true);
    const originalGeneration = await raw(id).inspectGeneration(
      Date.now() + 10_000,
    );
    await authority(id).revoke(a.token);
    expect(
      await authority(id).acquire(
        waiting,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toEqual({
      status: "effects_pending",
    });
    await evictDurableObject(authority(id));
    expect(
      await authority(id).acquire(
        waiting,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toEqual({
      status: "effects_pending",
    });
    expect(await raw(id).inspectGeneration(Date.now() + 10_000)).toBe(
      originalGeneration,
    );
    await runInDurableObject(raw(id), async (_instance, state) => {
      if (!state.container) throw new Error("Container missing");
      await nativeFiles(state.container).writeFile(
        "/workspace/project/resume",
        "resume",
      );
    });
    expect(await call).toMatchObject({
      kind: "result",
      exit_code: 0,
      execution_outcome: "completed",
    });
    expect(
      await authority(id).acquire(
        waiting,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toEqual({ status: "recovery_required" });
    expect(await authority(id).inspectSourceRecovery()).toMatchObject({
      status: "blocked",
      reason: "native_barrier_required",
      owner: { token: a.token, epoch: a.epoch },
    });
    expect(await raw(id).inspectGeneration(Date.now() + 10_000)).toBe(
      originalGeneration,
    );
    await expect(
      raw(id).perform(a.token, "runCommand", [command(["touch", "stale"])]),
    ).resolves.toEqual({ kind: "ownership_revoked" });
    await runInDurableObject(raw(id), async (_instance, state) => {
      if (!state.container) throw Error("Container missing");
      expect(
        await (
          await nativeFiles(state.container).readFile(
            "/workspace/project/settled",
          )
        ).text(),
      ).toBe("A");
    });
  } finally {
    await destroy(id);
    await call.catch(() => {});
  }
});

it("serializes late source capture and PostgreSQL finalization, including a committed lost response", async () => {
  const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
  const db = dbHandle.db;
  const id = newUuidV7(),
    workspaceId = newUuidV7(),
    snapshotId = newUuidV7();
  const sha = "a".repeat(40),
    newerSha = "b".repeat(40);
  const ledger = new DevelopmentCheckpointLedger(db);
  const entered = barrier(),
    resume = barrier();
  let oldLease!: SourceGenerationLease;
  let oldToken!: string;
  let staged!: Awaited<ReturnType<typeof ledger.stage>>;
  const capture = vi.fn(async () => {
    entered.open();
    await resume.wait;
    return sha;
  });
  let a: Promise<unknown> | undefined;
  try {
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Fence fixture",
      slug: `fence-${workspaceId}`,
    });
    await db.insert(schema.projects).values({
      templateVersionId: BASIC_VERSION_ID,
      databaseEnabled: true,
      accountsEnabled: false,
      id,
      workspaceId,
      name: "Fence fixture",
      slug: "fence",
    });
    await db.insert(schema.developmentDbSnapshots).values({
      id: snapshotId,
      projectId: id,
      objectKey: `fence/${id}`,
      sha256: "c".repeat(64),
      sizeBytes: 1,
      formatVersion: 1,
      status: "ready",
      readyAt: new Date(),
    });
    const backupId = crypto.randomUUID(),
      newerBackupId = crypto.randomUUID();
    await db.insert(schema.developmentSourceBackups).values(
      [backupId, newerBackupId].map((backup, index) => ({
        id: backup,
        projectId: id,
        providerBackupId: crypto.randomUUID(),
        dir: "/workspace/project",
        sizeBytes: 1,
        sha256: "d".repeat(64),
        format: "tar+zstd/1",
        gitCommitSha: index ? newerSha : sha,
      })),
    );
    a = withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
      oldLease = lease;
      staged = await lease.effect("durable", () =>
        ledger.stage(id, backupId, snapshotId),
      );
      await runInDurableObject(authority(id), async (_instance, state) => {
        const ownership = await state.storage.get<{
          active: { token: string };
        }>("lease-queue");
        if (!ownership?.active) throw new Error("lease missing");
        oldToken = ownership.active.token;
      });
      await lease.effect("durable", capture);
      return lease.effect("durable", () => ledger.finalize(id, staged.id));
    });
    const rejected = expect(a).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    await entered.wait;
    await authority(id).revoke(oldToken);
    expect(
      await authority(id).acquire(
        crypto.randomUUID(),
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toEqual({
      status: "effects_pending",
    });
    const [before] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id));
    expect(before?.currentDevelopmentCheckpointId).toBeNull();
    resume.open();
    await rejected;
    expect(capture).toHaveBeenCalledOnce();
    // B finalizes the exact staged artifact pair. No source recapture.
    await withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
      const recovered = await lease.effect("durable", () =>
        ledger.finalize(id, staged.id),
      );
      expect(recovered?.id).toBe(staged.id);
      const newer = await lease.effect("durable", () =>
        ledger.stage(id, newerBackupId, snapshotId),
      );
      const commit = vi.fn(async () => {
        await ledger.finalize(id, newer.id);
        throw new Error("Committed response lost");
      });
      const ready = await lease.effect("durable", commit, () =>
        ledger.inspectFinalized(id, newer.id),
      );
      expect(ready.id).toBe(newer.id);
      expect(commit).toHaveBeenCalledOnce();
    });
    const staleFinalize = vi.fn(() => ledger.finalize(id, staged.id));
    await expect(
      oldLease.effect("durable", staleFinalize),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(staleFinalize).not.toHaveBeenCalled();
    const [project] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id));
    if (!project?.currentDevelopmentCheckpointId)
      throw new Error("checkpoint missing");
    const [current] = await db
      .select()
      .from(schema.developmentCheckpoints)
      .where(
        eq(
          schema.developmentCheckpoints.id,
          project.currentDevelopmentCheckpointId,
        ),
      );
    expect(current).toMatchObject({
      sourceBackupId: newerBackupId,
      snapshotId,
      status: "ready",
      sequence: 2,
    });
  } finally {
    resume.open();
    await a?.catch(() => {});
    await destroy(id);
    await db
      .delete(schema.workspaces)
      .where(eq(schema.workspaces.id, workspaceId));
    await dbHandle.close();
  }
});

it.each([
  { mode: "retirement", databaseEnabled: true, databaseUsed: true },
  { mode: "fallback", databaseEnabled: true, databaseUsed: true },
  { mode: "retirement", databaseEnabled: false, databaseUsed: false },
  { mode: "retirement", databaseEnabled: true, databaseUsed: false },
] as const)(
  "verifies automatic source and recovery admission after $mode (enabled=$databaseEnabled, used=$databaseUsed) through the production path",
  async ({ mode, databaseEnabled, databaseUsed }) => {
    const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
    const db = dbHandle.db;
    const id = newUuidV7(),
      workspaceId = newUuidV7();
    const deadline = new OperationDeadline(180_000);
    try {
      await db.insert(schema.workspaces).values({
        id: workspaceId,
        name: "Native checkpoint",
        slug: `checkpoint-${workspaceId}`,
      });
      await db.insert(schema.projects).values({
        templateVersionId: BASIC_VERSION_ID,
        databaseEnabled,
        sourceContinuityBootstrap: true,
        id,
        workspaceId,
        name: "Native checkpoint",
        slug: "checkpoint",
      });
      await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
        const sandbox = getProjectSandbox(env, id);
        // This fixture creates a new owned Project, not an unverified legacy
        // checkout. Admit its provenance before seeding actual Git/files/D1.
        await sandbox.admitSourceContinuity(true, null, deadline.deadlineMs);
        await sandbox.mkdir("/workspace/project", deadline.deadlineMs);
        for (const [name, content] of Object.entries(
          inject("testApplication"),
        )) {
          await sandbox.writeSource(
            `/workspace/project/${name}`,
            encoder.encode(content),
            deadline.deadlineMs,
          );
        }
        if (!databaseUsed) {
          const config = JSON.parse(
            inject("testApplication")["wrangler.jsonc"] ?? "",
          );
          delete config.d1_databases;
          await sandbox.writeSource(
            "/workspace/project/wrangler.jsonc",
            encoder.encode(JSON.stringify(config)),
            deadline.deadlineMs,
          );
          await sandbox
            .runCommand({
              ...command(["rm", "-rf", "migrations"]),
              deadlineMs: deadline.deadlineMs,
            })
            .then((result) =>
              expect(result).toMatchObject({
                kind: "result",
                exit_code: 0,
                execution_outcome: "completed",
              }),
            );
          await sandbox.writeSource(
            "/workspace/project/src/server/index.ts",
            encoder.encode(`import { Hono } from "hono";
const app = new Hono();
app.get("/health", c => c.json({ status: "ok" }));
app.get("/api/database", c => c.json({ status: "ok", count: 0 }));
export default app;
`),
            deadline.deadlineMs,
          );
        }
        await sandbox.writeSource(
          "/workspace/project/.gitignore",
          encoder.encode("node_modules/\n.wrangler/\ndist/\n"),
          deadline.deadlineMs,
        );
        const run = async (argv: [string, ...string[]]) => {
          const result = await sandbox.runCommand({
            ...command(argv),
            deadlineMs: deadline.deadlineMs,
          });
          expect(result).toMatchObject({
            kind: "result",
            exit_code: 0,
            execution_outcome: "completed",
          });
        };
        await run(["git", "init", "-b", "vibeeasy/dev"]);
        await run([
          "pnpm",
          "install",
          "--offline",
          "--frozen-lockfile",
          "--store-dir",
          "/pnpm/store",
        ]);
        if (databaseUsed) {
          await applyLocalD1Migrations(sandbox, deadline);
          await run([
            "pnpm",
            "exec",
            "wrangler",
            "d1",
            "execute",
            "DB",
            "--local",
            `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
            "--command=INSERT INTO notes (text) VALUES ('native checkpoint')",
          ]);
        }
        await sandbox.writeFile(
          "/workspace/.vibeeasy-prepared.json",
          encoder.encode(
            JSON.stringify({
              runtime_generation: await sandbox.inspectGeneration(
                deadline.deadlineMs,
              ),
              schema_version: PREPARED_STATE_SCHEMA_VERSION,
              runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
              template_source_ref: BASIC_SOURCE_REF,
              template_version_id: BASIC_VERSION_ID,
              branch: "vibeeasy/dev",
              dependencies: true,
            }),
          ),
          deadline.deadlineMs,
        );
        await startDevServer(sandbox, {
          timeoutMs: deadline.remainingMs(60_000),
        });
        await sandbox.establishSourceContinuity(deadline.deadlineMs);
      });
      const service = new AdmittedIdeOperations(
        db,
        {
          getAuthorizedProject: async () => ({
            id,
            workspaceId,
            publicId: formatProjectId(id),
          }),
        } as never,
        new CloudflareWorkspaceRuntime(env),
        {
          withProjectLease: (project, action) =>
            withProjectLease(env.PROJECT_COORDINATOR, project, action),
        },
        undefined,
        undefined,
        undefined,
        undefined,
        createDevelopmentDbSnapshotService(db, env),
        undefined,
        createCheckpointSourceCapability(db, env),
      );
      const result = await nativePhase("manual verified checkpoint", () =>
        service.checkpoint(
          { userId: "native-fixture" } as never,
          formatProjectId(id),
        ),
      );
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, id));
      const [checkpoint] = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, id));
      expect(checkpoint).toMatchObject({ status: "ready" });
      expect(project?.currentDevelopmentCheckpointId).toBe(checkpoint?.id);
      if (!checkpoint?.sourceBackupId)
        throw new Error("native source backup missing");
      const [backup] = await db
        .select()
        .from(schema.developmentSourceBackups)
        .where(
          eq(schema.developmentSourceBackups.id, checkpoint.sourceBackupId),
        );
      expect(backup?.gitCommitSha).toBe(result.commit_sha);
      await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
        const sandbox = getProjectSandbox(env, id);
        expect((await sandbox.inspectRole("dev"))?.state).toBe("running");
        expect(
          await readLocalApplicationJson(sandbox, "/api/database", deadline),
        ).toMatchObject({
          status: "ok",
          count: databaseUsed ? 1 : 0,
        });
      });
      // The manual path supplied this durable source-operation identity. A trusted
      // caller can recover the lost whole-service response after physical loss.
      // Also prove an actual maintenance alarm invokes the same application
      // protocol with native DirectoryBackup/local D1 and real PostgreSQL.
      const maintenance = env.PROJECT_MAINTENANCE.getByName(id);
      const databaseUrl = inject("databaseUrl");
      await maintenance.markMutableActivity();
      await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
        const sandbox = getProjectSandbox(env, id);
        await sandbox.writeSource(
          "/workspace/project/automatic.txt",
          encoder.encode("automatic source"),
          deadline.deadlineMs,
        );
        if (databaseUsed) {
          const mutation = await sandbox.runCommand({
            ...command([
              "pnpm",
              "exec",
              "wrangler",
              "d1",
              "execute",
              "DB",
              "--local",
              `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
              "--command=INSERT INTO notes (text) VALUES ('automatic checkpoint')",
            ]),
            deadlineMs: deadline.deadlineMs,
          });
          expect(mutation).toMatchObject({
            kind: "result",
            exit_code: 0,
            timed_out: false,
            execution_outcome: "completed",
          });
        }
      });
      await evictDurableObject(maintenance);
      if (mode === "retirement" && databaseUsed) {
        // B is newer than the manual checkpoint: real Working D1 has two rows
        // and automatic.txt is still unsaved. Recover only bookkeeping ownership.
        const generation = await raw(id).inspectGeneration(deadline.deadlineMs);
        const bookkeeping = await owner(id);
        await authority(id).revoke(bookkeeping.token);
        await evictDurableObject(authority(id));
        await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
          const sandbox = getProjectSandbox(env, id);
          expect(await sandbox.inspectGeneration(deadline.deadlineMs)).toBe(
            generation,
          );
          expect(
            new TextDecoder().decode(
              (await sandbox.readSource(
                "/workspace/project/automatic.txt",
                1024,
                deadline.deadlineMs,
              )) ?? undefined,
            ),
          ).toBe("automatic source");
          expect(
            await readLocalApplicationJson(sandbox, "/api/database", deadline),
          ).toMatchObject({
            status: "ok",
            count: 2,
          });
        });
        expect(await authority(id).inspectSourceRecovery()).toMatchObject({
          status: "preserved",
          runtimeGeneration: generation,
          owner: { token: bookkeeping.token, epoch: bookkeeping.epoch },
          continuityRisk: false,
        });
        expect(await raw(id).inspectDestruction()).toBeNull();
      }
      await runInDurableObject(maintenance, async (instance, state) => {
        const localEnv = Reflect.get(instance, "env") as Env;
        const operations = new WorkspaceOperations(
          createExecutionContext(),
          localEnv,
        );
        const retirementEnv = {
          ...localEnv,
          WORKSPACE_OPERATIONS: {
            retireWorkspaceCompute: (
              ...args: Parameters<WorkspaceOperations["retireWorkspaceCompute"]>
            ) => {
              // Preserve the fallback recovery case through a real final veto,
              // after retirement-only capture has verified its source+D1 pair.
              return (async () => {
                if (mode === "fallback")
                  await instance.deferIdleRetirement(args[2]);
                return operations.retireWorkspaceCompute(...args);
              })();
            },
          },
        } as Env;
        Reflect.set(instance, "env", {
          ...retirementEnv,
          WORKSPACE_MAINTENANCE: {
            checkpoint: async (
              projectId: string,
              intentId: string,
              retire = false,
            ) => {
              return createAutomaticCheckpointService(
                retirementEnv,
                createDatabaseScope(databaseUrl),
              ).checkpoint(projectId, intentId, retire);
            },
          },
        });
        const saved = await state.storage.get<MaintenanceState>("maintenance");
        if (!saved) throw new Error("maintenance state missing");
        saved.firstUncheckpointedAt =
          Date.now() -
          DEFAULT_RUNTIME_CONFIG.maintenance.idleRetirementDelayMs -
          1;
        saved.lastMutableActivityAt = saved.firstUncheckpointedAt;
        saved.lastActivityAt = saved.firstUncheckpointedAt;
        await state.storage.put("maintenance", saved);
        await state.storage.setAlarm(Date.now() + 3_600_000);
      });
      // Fault only the completed native destroy response, retaining actual physical
      // destruction. Inspection must converge without issuing another destroy.
      if (mode === "retirement")
        await runInDurableObject(raw(id), (instance, state) => {
          if (!state.container) throw new Error("container missing");
          const original = state.container.destroy.bind(state.container);
          Reflect.set(instance, "originalTestDestroy", original);
          Reflect.set(instance, "testDestroyCalls", 0);
          state.container.destroy = async (...args) => {
            Reflect.set(
              instance,
              "testDestroyCalls",
              Reflect.get(instance, "testDestroyCalls") + 1,
            );
            await original(...args);
            throw new Error("owned completed destroy response lost");
          };
        });
      expect(
        await nativePhase("automatic checkpoint lifecycle", () =>
          runDurableObjectAlarm(maintenance),
        ),
      ).toBe(true);
      await runInDurableObject(maintenance, async (_instance, state) => {
        const saved = await state.storage.get<MaintenanceState>("maintenance");
        expect(saved?.checkpointedEpoch).toBeGreaterThan(0);
        expect(saved?.pendingCheckpoint).toBeNull();
        // Verified idle capture retires while controlled writers stay quiesced.
        if (!saved) throw new Error("maintenance state missing");
        if (mode === "retirement") {
          expect(saved.activityEpoch).toBe(saved.checkpointedEpoch);
          expect(saved.firstUncheckpointedAt).toBeNull();
          expect(saved.lastRetirement).toBe("retired");
          expect(await state.storage.getAlarm()).toBeNull();
        } else expect(saved.firstUncheckpointedAt).not.toBeNull();
        await state.storage.deleteAlarm();
      });
      const automaticRows = await db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, id));
      expect(automaticRows).toHaveLength(2);
      expect(automaticRows.every((row) => row.status === "ready")).toBe(true);
      if (!databaseUsed) {
        expect(automaticRows.every((row) => row.snapshotId === null)).toBe(
          true,
        );
        expect(
          await db
            .select()
            .from(schema.developmentDbSnapshots)
            .where(eq(schema.developmentDbSnapshots.projectId, id)),
        ).toEqual([]);
        expect((await env.DEVELOPMENT_DB_SNAPSHOTS.list()).objects).toEqual([]);
      } else
        expect(automaticRows.every((row) => row.snapshotId !== null)).toBe(
          true,
        );
      const [automaticProject] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, id));
      const latest = automaticRows.find(
        (row) => row.id === automaticProject?.currentDevelopmentCheckpointId,
      );
      if (!latest?.sourceBackupId || latest.id === checkpoint.id)
        throw new Error("automatic current checkpoint missing");
      const [automaticBackup] = await db
        .select()
        .from(schema.developmentSourceBackups)
        .where(eq(schema.developmentSourceBackups.id, latest.sourceBackupId));
      expect(automaticBackup?.gitCommitSha).not.toBe(result.commit_sha);
      if (mode === "retirement")
        await runInDurableObject(raw(id), (instance, state) => {
          if (!state.container) throw new Error("container missing");
          expect(Reflect.get(instance, "testDestroyCalls")).toBe(1);
          state.container.destroy = Reflect.get(
            instance,
            "originalTestDestroy",
          );
          Reflect.deleteProperty(instance, "originalTestDestroy");
          Reflect.deleteProperty(instance, "testDestroyCalls");
        });
      if (mode === "fallback") {
        await maintenance.markMutableActivity();
        await withProjectLease(env.PROJECT_COORDINATOR, id, () =>
          getProjectSandbox(env, id).writeSource(
            "/workspace/project/uncheckpointed.txt",
            encoder.encode("ephemeral"),
            Date.now() + 10_000,
          ),
        );
        const durableEpoch = await runInDurableObject(
          maintenance,
          async (_instance, state) => {
            const saved =
              await state.storage.get<MaintenanceState>("maintenance");
            await state.storage.deleteAlarm();
            return saved?.checkpointedEpoch;
          },
        );
        await nativePhase("unexpected physical loss", () => destroy(id));
        await runInDurableObject(maintenance, async (_instance, state) => {
          expect(
            (await state.storage.get<MaintenanceState>("maintenance"))
              ?.checkpointedEpoch,
          ).toBe(durableEpoch);
        });
      }
      expect(await raw(id).inspectCompute()).toEqual({ status: "cold" });
      if (mode === "retirement")
        await runInDurableObject(raw(id), async (_instance, state) => {
          expect(await state.storage.get("last-destruction")).toMatchObject({
            purpose: "idle_retirement",
            correlationId: latest.sourceBackupId,
          });
        });
      const runtime = new CloudflareWorkspaceRuntime(
        env,
        getProjectSandbox,
        undefined,
        undefined,
        createDevelopmentDbRecovery(db, env),
      );
      const replay = new DevelopmentCheckpointService(
        runtime,
        {
          withProjectLease: (project, action) =>
            withProjectLease(env.PROJECT_COORDINATOR, project, action),
        },
        new DevelopmentCheckpointLedger(db),
        new WorkspaceSourceService(db),
        createDevelopmentDbSnapshotService(db, env),
        createCheckpointSourceCapability(db, env),
      );
      // Replay preserves the original manual release intent. A reason mismatch
      // remains rejected before cold compute is touched.
      await expect(
        replay.checkpoint({
          projectId: id,
          intentId: checkpoint.sourceBackupId,
          reason: "automatic",
        }),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      expect((await runtime.inspect(id)).status).toBe("cold");
      await expect(
        replay.checkpoint({
          projectId: id,
          intentId: checkpoint.sourceBackupId,
          reason: "manual",
        }),
      ).resolves.toEqual(result);
      expect((await runtime.inspect(id)).status).toBe("cold");
      const coldAutomatic = createAutomaticCheckpointService(
        env,
        createDatabaseScope(databaseUrl),
      );
      await expect(
        coldAutomatic.checkpoint(id, latest.sourceBackupId),
      ).resolves.toEqual({ outcome: "checkpointed", backgroundActive: false });
      await expect(
        coldAutomatic.checkpoint(id, newUuidV7()),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect((await runtime.inspect(id)).status).toBe("cold");
      const [afterReplay] = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, id));
      expect(afterReplay?.currentDevelopmentCheckpointId).toBe(latest.id);
      expect(
        await db
          .select()
          .from(schema.developmentCheckpoints)
          .where(eq(schema.developmentCheckpoints.projectId, id)),
      ).toHaveLength(2);
      const recover = () =>
        withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
          const sourceService = new WorkspaceSourceService(db);
          const source = {
            ...(await sourceService.template(id)),
            checkpoint:
              (await sourceService.currentCheckpoint(id)) ?? undefined,
          };
          expect(
            (
              await nativePhase("cold source+D1 ensure", () =>
                runtime.ensure(id, source, true),
              )
            ).status,
          ).toBe("ready");
          const sandbox = getProjectSandbox(env, id);
          expect(
            new TextDecoder().decode(
              (await sandbox.readSource(
                "/workspace/project/automatic.txt",
                100,
                Date.now() + 10_000,
              )) ?? undefined,
            ),
          ).toBe("automatic source");
          // Recovery owns its own preparation deadline. Verify its ready result
          // with the existing 10s observation cap, not the expired setup clock.
          const observationDeadline = new OperationDeadline(10_000);
          if (!databaseUsed) {
            // Vite persists generic Worker resources, and its local explorer
            // creates namespace alarm metadata even without bindings. Actual
            // D1 database files must remain absent (exclude only that metadata).
            const d1Files = await sandbox.runCommand({
              ...command([
                "sh",
                "-c",
                'if test -d "$1"; then find "$1" -type f -name "*.sqlite*" ! -name "metadata.sqlite" ! -name "metadata.sqlite-wal" ! -name "metadata.sqlite-shm" -print -quit; fi',
                "fixture",
                `${LOCAL_D1_PERSIST_PATH}/v3/d1`,
              ]),
              deadlineMs: observationDeadline.deadlineMs,
            });
            expect(d1Files).toMatchObject({
              kind: "result",
              exit_code: 0,
              execution_outcome: "completed",
              timed_out: false,
              truncated: false,
              stdout: "",
            });
            expect(
              await sandbox.exists("/workspace/project/migrations"),
            ).toEqual({ exists: false });
          }
          expect(
            await readLocalApplicationJson(
              sandbox,
              "/api/database",
              observationDeadline,
            ),
          ).toMatchObject({ status: "ok", count: databaseUsed ? 2 : 0 });
        });
      if (mode === "fallback") {
        await expect(recover()).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
          definition: { retry: "inspect_first" },
        });
        expect(await raw(id).inspectCompute()).toEqual({ status: "cold" });
        await runInDurableObject(raw(id), async (_instance, state) => {
          expect(await state.storage.get("source-continuity")).toMatchObject({
            risk: true,
            coverage: { checkpointId: latest.id },
          });
        });
        expect(
          (await new DevelopmentCheckpointLedger(db).currentForHydration(id))
            ?.id,
        ).toBe(latest.id);
        // An ordinary manual save must also refuse without waking compute or
        // creating a new pair. Selected operator restoration has its own native
        // development-db fixture; it cannot stand in for automatic recovery here.
        await expect(
          replay.checkpoint({
            projectId: id,
            intentId: newUuidV7(),
            reason: "manual",
          }),
        ).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
        });
        expect(await raw(id).inspectCompute()).toEqual({ status: "cold" });
        expect(
          (await new DevelopmentCheckpointLedger(db).currentForHydration(id))
            ?.id,
        ).toBe(latest.id);
        expect(
          await db
            .select()
            .from(schema.developmentCheckpoints)
            .where(eq(schema.developmentCheckpoints.projectId, id)),
        ).toHaveLength(2);
      } else await recover();
    } finally {
      await runInDurableObject(
        env.PROJECT_MAINTENANCE.getByName(id),
        async (_instance, state) => {
          await state.storage.deleteAll();
          await state.storage.deleteAlarm();
        },
      );
      await runInDurableObject(raw(id), (instance, state) => {
        const original = Reflect.get(instance, "originalTestDestroy");
        if (original && state.container) state.container.destroy = original;
      });
      await destroy(id);
      const backups = await db
        .select()
        .from(schema.developmentSourceBackups)
        .where(eq(schema.developmentSourceBackups.projectId, id));
      for (const backup of backups)
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
          `${SOURCE_BACKUP_STORAGE.prefix}${backup.providerBackupId}.tar.zst`,
        );
      const snapshots = await db
        .select()
        .from(schema.developmentDbSnapshots)
        .where(eq(schema.developmentDbSnapshots.projectId, id));
      for (const snapshot of snapshots)
        await env.DEVELOPMENT_DB_SNAPSHOTS.delete(snapshot.objectKey);
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await dbHandle.close();
    }
  },
  CHECKPOINT_RECOVERY_FIXTURE_TIMEOUT_MS,
);
