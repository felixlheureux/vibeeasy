import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { createConnectedDatabase, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";
import { createDatabaseScope } from "../../../src/database-scope.js";
import { AdmittedIdeOperations } from "../../../src/ide/admitted-operations.js";
import {
  createWorkspaceCoordinator,
  withProjectLease,
} from "../../../src/ide/coordinator-client.js";
import type { WorkspaceRuntime } from "../../../src/ide/runtime.js";
import {
  createScopedCheckpointLedger,
  createScopedWorkspaceSource,
} from "../../../src/ide/scoped-persistence.js";
import { HeadlessIdeService } from "../../../src/ide/service.js";
import { createScopedProjects } from "../../../src/projects/scoped-service.js";
import { ProjectsService } from "../../../src/projects/service.js";
import type { LeaseState } from "../../../src/sandbox/coordinator-lease.js";
import {
  readWorkspaceFile,
  writeWorkspaceFile,
} from "../../../src/sandbox/files.js";
import {
  executionEnvironment,
  SUPERVISOR,
} from "../../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";
import type { WorkspaceSandbox } from "../../../src/sandbox/workspace.js";
import {
  PREPARED_STATE_SCHEMA_VERSION,
  RUNTIME_COMPATIBILITY_VERSION,
  WorkspaceManager,
} from "../../../src/sandbox/workspace.js";
import { assertNativeCancellation } from "./cancellation-fixture.js";
import { nativePhase } from "./phase-fixture.js";
import { assertSemanticRestart } from "./semantic-restart-fixture.js";

it("releases a settled native rejection but blocks unproven recovery without destroying compute", async () => {
  const id = newUuidV7();
  const coordinator = env.PROJECT_COORDINATOR.getByName(id);
  const compute = env.PROJECT_SANDBOX.getByName(id);
  try {
    await expect(
      withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
        const owned = getProjectSandbox(env, id);
        await owned.ensureCompute();
        // Receiver admission precedes validation; its rejection settles the
        // compute effect and requests recycle without retaining active ownership.
        await owned.readSource(
          "/workspace/outside-project",
          1024,
          Date.now() + 10000,
        );
      }),
    ).rejects.toThrow("Invalid source path");
    await runInDurableObject(coordinator, async (_instance, state) => {
      expect(await state.storage.get("admitted-effects")).toBeUndefined();
      expect(await state.storage.get<LeaseState>("lease-queue")).toMatchObject({
        active: null,
        needsRecycle: true,
      });
    });
    const next = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    expect(next).toEqual({ status: "recovery_required" });
    expect(await compute.inspectCompute()).not.toEqual({ status: "cold" });
    expect(await compute.inspectDestruction()).toBeNull();
  } finally {
    await compute.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});

it("combines F1–F5 on one owned Project with native compute and PostgreSQL", async () => {
  const dbHandle = await createConnectedDatabase(inject("databaseUrl"));
  const db = dbHandle.db;
  const id = newUuidV7();
  const workspaceId = newUuidV7();
  const userId = newUuidV7();
  const projectId = formatProjectId(id);
  const actor = { userId };
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const coordinator = env.PROJECT_COORDINATOR.getByName(id);
  // Keep native inactivity from ending this owned fixture while assertions run.
  const hold = crypto.randomUUID();
  const source = "unsaved unique marker\nrepeat repeat\n";
  try {
    await db.insert(schema.user).values({
      id: userId,
      name: "Lease fixture",
      email: `${userId}@example.com`,
    });
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "Lease fixture",
      slug: `lease-${workspaceId}`,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId, role: "owner" });
    await db.insert(schema.projects).values({
      databaseEnabled: true,
      accountsEnabled: false,
      id,
      workspaceId,
      name: "Lease fixture",
      slug: "lease",
    });
    await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
      const owned = getProjectSandbox(env, id);
      await owned.admitSourceContinuity(true, null, Date.now() + 10_000);
      await owned.ensureCompute();
      await owned.mkdir("/workspace/project");
      await writeWorkspaceFile(
        owned,
        "unsaved.txt",
        new TextEncoder().encode(source),
      );
    });
    const generation = async () => {
      const result = await withProjectLease(
        env.PROJECT_COORDINATOR,
        id,
        async () =>
          getProjectSandbox(env, id).runCommand({
            argv: [
              "node",
              SUPERVISOR,
              "generation",
              JSON.stringify({ token: crypto.randomUUID() }),
            ],
            cwd: "/workspace",
            env: executionEnvironment(),
            deadlineMs: Date.now() + 10_000,
            maxOutputBytes: 4096,
          }),
      );
      expect(result).toMatchObject({
        kind: "result",
        exit_code: 0,
        execution_outcome: "completed",
      });
      if (result.kind !== "result")
        throw new Error("Generation probe not started");
      const value = JSON.parse(result.stdout).generation;
      expect(value).toMatch(/^[0-9a-f-]{36}$/);
      return value;
    };
    const originalGeneration = await generation();
    // Hydration is outside this regression. Source I/O uses the actual native
    // descriptor-pinned path; authorization/repository lookup use PostgreSQL.
    const runtime = {
      readFile: async (_id, _source, path) =>
        readWorkspaceFile(getProjectSandbox(env, id), path),
      writeFile: async (_id, _source, path, bytes) =>
        writeWorkspaceFile(getProjectSandbox(env, id), path, bytes),
    } satisfies Pick<WorkspaceRuntime, "readFile" | "writeFile">;
    const withDatabase = createDatabaseScope(inject("databaseUrl"));
    const service = new HeadlessIdeService(
      (action) =>
        withDatabase(async (fresh) => {
          const projects = new ProjectsService(fresh);
          return action({ projects });
        }),
      createWorkspaceCoordinator(env.PROJECT_COORDINATOR),
      async () => {}, // This fixture isolates lease settlement; scheduler proof is separate.
      (lease) =>
        new AdmittedIdeOperations(
          null,
          createScopedProjects(withDatabase, DEFAULT_QUOTA_POLICY.projects),
          runtime as WorkspaceRuntime,
          lease,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          createScopedCheckpointLedger(withDatabase),
          undefined,
          createScopedWorkspaceSource(withDatabase),
        ),
    );
    // A confirmed absent file is settled observation, not lost runtime work.
    await expect(
      service.readText(actor, projectId, "PROJECT.md"),
    ).rejects.toMatchObject({ code: "workspace.file_not_found" });
    await runInDurableObject(coordinator, async (_instance, state) => {
      expect(await state.storage.get<LeaseState>("lease-queue")).toMatchObject({
        active: null,
        needsRecycle: false,
      });
    });
    expect(await generation()).toBe(originalGeneration);
    await expect(
      service.editFile(actor, projectId, {
        path: "PROJECT.md",
        old_text: "missing",
        new_text: "replacement",
      }),
    ).rejects.toMatchObject({ code: "workspace.file_not_found" });
    await runInDurableObject(coordinator, async (_instance, state) => {
      expect(await state.storage.get<LeaseState>("lease-queue")).toMatchObject({
        active: null,
        needsRecycle: false,
      });
    });
    for (const [old_text, code] of [
      ["missing", "edit.context_not_found"],
      ["repeat", "edit.context_ambiguous"],
    ]) {
      await expect(
        service.editFile(actor, projectId, {
          path: "unsaved.txt",
          old_text,
          new_text: "replacement",
        }),
      ).rejects.toMatchObject({ code, definition: { retry: "inspect_first" } });
      expect(
        new TextDecoder().decode(
          await service.readFile(actor, projectId, "unsaved.txt"),
        ),
      ).toBe(source);
      await runInDurableObject(coordinator, async (_instance, state) => {
        const lease = await state.storage.get<LeaseState>("lease-queue");
        // Clean idle ownership retains its monotonic epoch.
        expect(lease).toMatchObject({ active: null, needsRecycle: false });
      });
      expect(await generation()).toBe(originalGeneration);
    }
    expect(
      await service.editFile(actor, projectId, {
        path: "unsaved.txt",
        old_text: "unique",
        new_text: "unique",
      }),
    ).toMatchObject({ changed: false, replacements: 0 });
    const owner = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (owner.status !== "acquired")
      throw new Error("Clean lease not available");
    expect(await coordinator.sourceGeneration(owner.token)).toBe(0);
    await coordinator.release(owner.token);
    expect(await generation()).toBe(originalGeneration);
    expect(
      new TextDecoder().decode(
        await service.readFile(actor, projectId, "unsaved.txt"),
      ),
    ).toBe(source);
    // F3: revoke bookkeeping-only A, then admit B without discarding source.
    const a = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (a.status !== "acquired") throw Error("A not admitted");
    await coordinator.revoke(a.token);
    const b = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (b.status !== "acquired") throw Error("B not admitted");
    try {
      await compute.perform(b.token, "mkdir", ["/workspace/project"]);
      await compute.perform(b.token, "writeSource", [
        "/workspace/project/unsaved.txt",
        new TextEncoder().encode("B source"),
        Date.now() + 10000,
      ]);
      expect(
        await compute.perform(a.token, "writeSource", [
          "/workspace/project/unsaved.txt",
          new TextEncoder().encode("stale"),
          Date.now() + 10000,
        ]),
      ).toEqual({ kind: "ownership_revoked" });
      expect(
        await compute.perform(a.token, "runCommand", [
          {
            argv: ["touch", "stale"],
            cwd: "/workspace/project",
            env: executionEnvironment(),
            deadlineMs: Date.now() + 10000,
            maxOutputBytes: 4096,
          },
        ]),
      ).toEqual({ kind: "ownership_revoked" });
    } finally {
      await coordinator.release(b.token);
    }
    // F4: actual offline semantic installation, exited role and adapter restart.
    await withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
      await nativePhase("lease.semantic_restart", () =>
        assertSemanticRestart(
          getProjectSandbox(env, id) as never,
          id,
          false,
          compute,
        ),
      );
    });
    // F5: held real output, deadline and guarded cleanup on the same native DO.
    await nativePhase("lease.native_cancellation", () =>
      assertNativeCancellation(compute),
    );
    expect(
      new TextDecoder().decode(
        await service.readFile(actor, projectId, "unsaved.txt"),
      ),
    ).toBe("B source");
    expect(await generation()).toBe(originalGeneration);
    // F2: obtain a genuine exit-zero unknown receipt from the native supervisor.
    // Feed that observation into the production preparation consumer, never
    // rerun the command to infer success. Git hydration alone is out of scope.
    const unknown = await withProjectLease(
      env.PROJECT_COORDINATOR,
      id,
      async () => {
        const owned = getProjectSandbox(env, id);
        const result = await owned.runCommand({
          argv: [
            "node",
            "-e",
            "const {spawn}=require('node:child_process');const c=spawn('node',['-e','setInterval(()=>{},100)'],{detached:true,stdio:['ignore',1,2]});require('node:fs').writeFileSync('escaped-pid',String(c.pid));c.unref();process.exit(0)",
          ],
          cwd: "/workspace/project",
          env: executionEnvironment(),
          deadlineMs: Date.now() + 5000,
          maxOutputBytes: 4096,
        });
        expect(result).toMatchObject({
          kind: "result",
          exit_code: 0,
          timed_out: false,
          execution_outcome: "unknown",
        });
        try {
          const marker = new TextEncoder().encode(
            JSON.stringify({
              runtime_generation: await compute.inspectGeneration(
                Date.now() + 10000,
              ),
              schema_version: PREPARED_STATE_SCHEMA_VERSION,
              runtime_compatibility_version: RUNTIME_COMPATIBILITY_VERSION,
              template_source_ref: "fixture-source",
              template_version_id: "fixture-version",
              branch: "vibeeasy/dev",
              dependencies: false,
            }),
          );
          const writes = vi.fn();
          const boundary = new Proxy(owned, {
            get(target, key) {
              if (key === "configureGitAccess") return async () => {};
              if (key === "readFile") return async () => marker;
              if (key === "writeFile") return writes;
              if (key === "runCommand") return async () => result;
              const value = Reflect.get(target, key);
              return typeof value === "function" ? value.bind(target) : value;
            },
          }) as WorkspaceSandbox;
          const manager = new WorkspaceManager();
          const spec = {
            template: {
              versionId: "fixture-version",
              sourceRef: "fixture-source",
              bootstrapAllowed: true,
              continuityBootstrapAllowed: true,
            },
            branch: "vibeeasy/dev",
            databaseEnabled: true,
            accountsEnabled: false,
          };
          await expect(
            nativePhase("lease.unknown_ensure", () =>
              manager.ensure(boundary, spec, { startDevelopmentProcess: true }),
            ),
          ).rejects.toMatchObject({
            code: "workspace.outcome_unknown",
          });
          await expect(
            nativePhase("lease.unknown_checkpoint", () =>
              manager.prepareLocalCheckpoint(boundary, spec),
            ),
          ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
          expect(writes).not.toHaveBeenCalled();
          const [project] = await db
            .select()
            .from(schema.projects)
            .where(eq(schema.projects.id, id));
          expect(project?.currentDevelopmentCheckpointId).toBeNull();
        } finally {
          const cleanup = await nativePhase("lease.unknown_cleanup", () =>
            owned.runCommand({
              argv: [
                "node",
                "-e",
                "const f=require('node:fs');const pid=Number(f.readFileSync('escaped-pid','utf8'));try{process.kill(pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')throw e}",
              ],
              cwd: "/workspace/project",
              env: executionEnvironment(),
              deadlineMs: Date.now() + 10000,
              maxOutputBytes: 4096,
            }),
          );
          expect(cleanup).toMatchObject({
            kind: "result",
            exit_code: 0,
            execution_outcome: "completed",
          });
        }
        return result;
      },
    );
    // Native settlement releases local admission while the command result
    // remains unknown. External effects still require receipt inspection.
    expect(unknown).toMatchObject({
      execution_outcome: "unknown",
      local_activity: "settled",
    });
    await runInDurableObject(coordinator, async (_instance, state) => {
      expect(await state.storage.get<LeaseState>("lease-queue")).toMatchObject({
        active: null,
        needsRecycle: false,
      });
      expect(await state.storage.get("admitted-effects")).toBeUndefined();
    });
    await withProjectLease(env.PROJECT_COORDINATOR, id, async (next) => {
      expect(await next.current()).toBeGreaterThanOrEqual(0);
    });
  } finally {
    try {
      await compute.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: hold,
      });
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    } finally {
      await dbHandle.close();
    }
  }
}, 120000);
