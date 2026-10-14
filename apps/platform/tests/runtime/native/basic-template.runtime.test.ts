import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { observeWorkspaceState } from "../../../src/ide/workspace-state.js";
import {
  BASIC_INITIAL_SHA,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  getDevServerStartupEvidence,
  runCommand,
} from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

it("starts exact immutable Basic offline through the managed Vite role without D1", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const deadline = new OperationDeadline(180_000);
  try {
    const manager = new WorkspaceManager();
    const source = {
      branch: "vibeeasy/dev",
      databaseEnabled: false,
      accountsEnabled: false,
      template: {
        versionId: BASIC_VERSION_ID,
        sourceRef: BASIC_SOURCE_REF,
        bootstrapAllowed: true,
        continuityBootstrapAllowed: true,
      },
    };
    let result: Awaited<ReturnType<typeof manager.ensure>>;
    try {
      const prepared = await manager.ensure(sandbox, source, { deadline });
      expect(prepared).toMatchObject({ status: "ready", dev_process_id: null });
      expect(await sandbox.inspectRole("dev", deadline.deadlineMs)).toBeNull();
      expect(await sandbox.inspectCompute()).toEqual({ status: "available" });
      const unsaved = new TextEncoder().encode(
        "unsaved source retained by local startup",
      );
      await sandbox.writeSource(
        "/workspace/project/unsaved.txt",
        unsaved,
        deadline.deadlineMs,
      );
      const markerBefore = await sandbox.readFile(
        "/workspace/.vibeeasy-prepared.json",
        8192,
        deadline.deadlineMs,
      );
      const [first, concurrent] = await Promise.all([
        manager.ensure(sandbox, source, {
          deadline,
          startDevelopmentProcess: true,
        }),
        manager.ensure(sandbox, source, {
          deadline,
          startDevelopmentProcess: true,
        }),
      ]);
      result = first;
      expect(concurrent.dev_process_id).toBe(first.dev_process_id);
      const reused = await manager.ensure(sandbox, source, {
        deadline,
        startDevelopmentProcess: true,
      });
      expect(reused.dev_process_id).toBe(result.dev_process_id);
      expect(
        await sandbox.readSource(
          "/workspace/project/unsaved.txt",
          8192,
          deadline.deadlineMs,
        ),
      ).toEqual(unsaved);
      expect(
        await sandbox.readFile(
          "/workspace/.vibeeasy-prepared.json",
          8192,
          deadline.deadlineMs,
        ),
      ).toEqual(markerBefore);
      const preparationOnly = await manager.ensure(sandbox, source, {
        deadline,
      });
      expect(preparationOnly.dev_process_id).toBe(result.dev_process_id);
    } catch (error) {
      // This fixture is exact public starter source with no customer/auth inputs.
      // The existing startup owner bounds its output; preserve its first failure.
      if (error instanceof Error) {
        const evidence = getDevServerStartupEvidence(error);
        if (evidence)
          throw new Error(`Basic startup: ${JSON.stringify(evidence)}`, {
            cause: error,
          });
      }
      throw error;
    }
    expect(result.status).toBe("ready");
    expect(result.head_sha).toBe(BASIC_INITIAL_SHA);
    const localChecks = await runCommand(
      sandbox,
      [
        "node",
        "--input-type=module",
        "-e",
        `import assert from 'node:assert/strict'; const origin=${JSON.stringify(LOCAL_APP_ORIGIN)}; const health=await fetch(origin+'/health'); assert.equal(health.status,200); assert.deepEqual(await health.json(),{status:'ok'}); const converted=await fetch(origin+'/api/convert?value=100&from=celsius'); assert.equal(converted.status,200); assert.deepEqual(await converted.json(),{value:212,unit:'fahrenheit'}); console.log('Basic local health and conversion accepted');`,
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(localChecks);
    expect(localChecks.stdout).toContain(
      "Basic local health and conversion accepted",
    );
    const d1Files = await runCommand(
      sandbox,
      [
        "sh",
        "-c",
        'if test -d "$1"; then find "$1" -type f -name "*.sqlite*" ! -name "metadata.sqlite" ! -name "metadata.sqlite-wal" ! -name "metadata.sqlite-shm" -print -quit; fi',
        "fixture",
        "/workspace/.vibeeasy/d1/v3/d1",
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(d1Files);
    expect(d1Files.stdout.trim()).toBe("");
    const installed = await runCommand(
      sandbox,
      [
        "pnpm",
        "install",
        "--offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(90_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(installed);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}, 180_000);

it("observes prepared source without a dev role across DO restart and fails closed on continuity/cold compute", async () => {
  const id = newUuidV7();
  let sandbox = await leasedNativeSandbox(id);
  const manager = new WorkspaceManager();
  const deadline = new OperationDeadline(30_000);
  const source = {
    branch: "vibeeasy/dev",
    databaseEnabled: false,
    accountsEnabled: false,
    template: {
      versionId: BASIC_VERSION_ID,
      sourceRef: BASIC_SOURCE_REF,
      bootstrapAllowed: true,
      continuityBootstrapAllowed: true,
    },
  };
  const capture = () =>
    runInDurableObject(rawNativeSandbox(sandbox), async (_instance, state) => ({
      continuity: await state.storage.get("source-continuity"),
      hold: await state.storage.get("active-work"),
    }));
  const assertReady = async () => {
    const before = await capture();
    const state = await manager.inspect(
      sandbox,
      source.branch,
      deadline.deadlineMs,
    );
    expect(state).toMatchObject({ status: "ready", dev_process_id: null });
    expect(observeWorkspaceState(state)).toEqual({
      workspace: { status: "ready" },
      development_process: { status: "not_running" },
    });
    expect(await capture()).toEqual(before);
  };
  try {
    expect(await sandbox.observePreparedSource(deadline.deadlineMs)).toBeNull();
    expect(await sandbox.inspectCompute()).toEqual({ status: "cold" });
    await manager.prepare(sandbox, source, { deadline });
    await assertReady();
    await sandbox.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
    await evictDurableObject(rawNativeSandbox(sandbox));
    sandbox = currentNativeSandbox(id);
    expect(await sandbox.inspectCompute()).toEqual({ status: "starting" });
    const before = await capture();
    expect(
      await sandbox.observePreparedSource(deadline.deadlineMs),
    ).not.toBeNull();
    expect(await capture()).toEqual(before);
    const authority = env.PROJECT_COORDINATOR.getByName(id);
    await runInDurableObject(authority, async (_instance, state) => {
      await state.storage.put("source-recovery", {
        id: crypto.randomUUID(),
        sourceGeneration: 0,
        status: "blocked",
        reason: "native_barrier_required",
        continuityRisk: true,
      });
    });
    expect(await sandbox.observePreparedSource(deadline.deadlineMs)).toBeNull();
    await runInDurableObject(authority, async (_instance, state) => {
      await state.storage.delete("source-recovery");
    });
    await runInDurableObject(
      rawNativeSandbox(sandbox),
      async (_instance, state) => {
        const continuity =
          await state.storage.get<Record<string, unknown>>("source-continuity");
        await state.storage.put("source-continuity", {
          ...continuity,
          risk: true,
        });
      },
    );
    expect(await sandbox.observePreparedSource(deadline.deadlineMs)).toBeNull();
    await sandbox.releaseWork(nativeLeaseToken(id));
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
  expect(await sandbox.observePreparedSource(deadline.deadlineMs)).toBeNull();
  expect(await sandbox.inspectCompute()).toEqual({ status: "cold" });
});
