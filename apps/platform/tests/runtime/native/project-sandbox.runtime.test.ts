import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../../../src/errors.js";
import { withProjectLease } from "../../../src/ide/coordinator-client.js";
import type { LeaseState } from "../../../src/sandbox/coordinator-lease.js";
import { receiveNativeFailure } from "../../../src/sandbox/native-error.js";
import { execNative, waitForNative } from "../../../src/sandbox/native-exec.js";
import {
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  supervisedJson,
  withNativeDeadline,
} from "../../../src/sandbox/native-process.js";
import { startDevServer } from "../../../src/sandbox/processes.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";
import { nativePhase } from "./phase-fixture.js";

it("records already-cold bookkeeping recovery without claiming source preservation", async () => {
  const id = newUuidV7();
  const authority = env.PROJECT_COORDINATOR.getByName(id);
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const acquire = () =>
    authority.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
  const first = await acquire();
  if (first.status !== "acquired") throw Error("Missing holder");
  await authority.revoke(first.token);
  const next = await acquire();
  if (next.status !== "acquired") throw Error("Missing recovered holder");
  expect(await compute.inspectCompute()).toEqual({ status: "cold" });
  expect(await compute.inspectDestruction()).toBeNull();
  const receipt = await authority.inspectSourceRecovery();
  expect(receipt).toMatchObject({
    status: "cold",
    continuityRisk: true,
    owner: { token: first.token, epoch: first.epoch },
  });
  await authority.revoke(next.token);
  await evictDurableObject(authority);
  const later = await acquire();
  if (later.status !== "acquired") throw Error("Missing later holder");
  expect(await authority.inspectSourceRecovery()).toMatchObject({
    status: "cold",
    continuityRisk: true,
    owner: { token: next.token, epoch: next.epoch },
  });
  expect(await compute.inspectCompute()).toEqual({ status: "cold" });
  if (!receipt) throw Error("Missing cold evidence");
  expect(
    await authority.completeSourceRecovery(receipt.id, crypto.randomUUID()),
  ).toBe(false);
  await authority.release(later.token, later.epoch);
});

it("preserves newer Git/source/local SQLite through bookkeeping recovery and blocks uncertain native recovery", async () => {
  const id = newUuidV7();
  const authority = env.PROJECT_COORDINATOR.getByName(id);
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const deadline = () =>
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const expire = async () =>
    runInDurableObject(authority, async (_instance, state) => {
      const lease = await state.storage.get<LeaseState>("lease-queue");
      if (!lease?.active) throw Error("Missing owner");
      lease.active.expiresAt = 0;
      await state.storage.put("lease-queue", lease);
    });
  const inspect = () =>
    runInDurableObject(compute, async (_instance, state) => {
      if (!state.container?.running) throw Error("Expected extant source");
      const process = await state.container.exec(
        [
          "node",
          "-e",
          `const f=require('node:fs'),c=require('node:crypto'),{execFileSync:e}=require('node:child_process'),{DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/workspace/.vibeeasy/d1/sentinel.sqlite');console.log(JSON.stringify({hash:c.createHash('sha256').update(f.readFileSync('tracked')).update(f.readFileSync('added')).digest('hex'),deleted:!f.existsSync('deleted'),head:e('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:e('git',['status','--porcelain'],{encoding:'utf8'}),sentinel:d.prepare('select value from sentinel').get().value}));d.close();`,
        ],
        { cwd: "/workspace/project", env: executionEnvironment() },
      );
      const output = await process.output();
      expect(output.exitCode).toBe(0);
      return JSON.parse(new TextDecoder().decode(output.stdout));
    });
  try {
    await withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
      await lease.advance();
      const owned = (
        await import("../../../src/sandbox/runtime.js")
      ).getProjectSandbox(env, id);
      await owned.mkdir("/workspace/project");
      const result = await owned.runCommand({
        argv: [
          "node",
          "-e",
          `const f=require('node:fs'),{execFileSync:e}=require('node:child_process'),{DatabaseSync}=require('node:sqlite');f.writeFileSync('tracked','A');f.writeFileSync('deleted','A');e('git',['init','-b','vibeeasy/dev']);e('git',['config','user.name','Fixture']);e('git',['config','user.email','fixture@example.com']);e('git',['add','.']);e('git',['commit','-m','A']);f.writeFileSync('tracked','B tracked');f.writeFileSync('added','B added');f.unlinkSync('deleted');f.mkdirSync('/workspace/.vibeeasy/d1',{recursive:true});const d=new DatabaseSync('/workspace/.vibeeasy/d1/sentinel.sqlite');d.exec("create table sentinel(value text);insert into sentinel values('B database')");d.close();`,
        ],
        cwd: "/workspace/project",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10_000,
        maxOutputBytes: 4096,
      });
      expect(result).toMatchObject({
        kind: "result",
        exit_code: 0,
        execution_outcome: "completed",
      });
    });
    const before = await nativePhase("source_recovery.baseline", inspect);
    expect(before).toMatchObject({
      deleted: true,
      sentinel: "B database",
      hash: "0887a1851739c59f05bcf55868463483a8173b61ef89f163d162343d608f00c6",
    });
    expect(before.status).toContain(" M tracked");
    expect(before.status).toContain(" D deleted");
    expect(before.status).toContain("?? added");
    const generation = await compute.inspectGeneration(Date.now() + 10_000);
    // Lost release before commit on an owner with no native participation.
    const old = await authority.acquire(crypto.randomUUID(), 0, deadline());
    if (old.status !== "acquired") throw Error("Missing old owner");
    await expire();
    expect(await authority.release(old.token, old.epoch)).toBe(false);
    await evictDurableObject(authority);
    const ticket = crypto.randomUUID();
    const [next, duplicate] = await nativePhase(
      "source_recovery.bookkeeping_barrier",
      () =>
        Promise.all([
          authority.acquire(ticket, 0, deadline()),
          authority.acquire(ticket, 0, deadline()),
        ]),
    );
    expect(duplicate).toEqual(next);
    if (next.status !== "acquired")
      throw Error(`Bookkeeping recovery refused: ${next.status}`);
    expect(await compute.inspectGeneration(Date.now() + 10_000)).toBe(
      generation,
    );
    expect(
      await nativePhase("source_recovery.preserved_disk", inspect),
    ).toEqual(before);
    expect(await authority.inspectSourceRecovery()).toMatchObject({
      status: "preserved",
      runtimeGeneration: generation,
      owner: { token: old.token, epoch: old.epoch },
      continuityRisk: false,
      sourceGeneration: 1,
    });
    const recovery = await authority.inspectSourceRecovery();
    if (!recovery) throw Error("Missing recovery receipt");
    expect(await compute.recycleCompute(recovery.id)).toBe(false);
    expect(await authority.admitRecycle(recovery.id)).toBe(false);
    expect(
      await authority.completeSourceRecovery(recovery.id, generation),
    ).toBe(false);
    expect(
      await compute.perform(old.token, "writeSource", [
        "/workspace/project/tracked",
        new TextEncoder().encode("stale"),
        Date.now() + 10_000,
      ]),
    ).toEqual({ kind: "ownership_revoked" });
    expect(await authority.heartbeat(old.token)).toBe(false);
    // An acknowledged native write followed by expired release is ambiguous.
    await compute.perform(next.token, "writeSource", [
      "/workspace/project/tracked",
      new TextEncoder().encode("B tracked"),
      Date.now() + 10_000,
    ]);
    await expire();
    expect(await authority.release(next.token, next.epoch)).toBe(false);
    expect(await authority.acquire(crypto.randomUUID(), 0, deadline())).toEqual(
      { status: "recovery_required" },
    );
    await evictDurableObject(authority);
    // Native DO restart is covered by the retained stale-caller fixture with
    // authoritative active work retention, independently of expired ownership.
    expect(await authority.acquire(crypto.randomUUID(), 0, deadline())).toEqual(
      { status: "recovery_required" },
    );
    expect(
      await nativePhase("source_recovery.preserved_disk", inspect),
    ).toEqual(before);
    expect(await compute.inspectDestruction()).toBeNull();
    await compute.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
    expect(await compute.inspectDestruction()).toMatchObject({
      purpose: "owned_test_reset",
      continuity: "potentially_lost",
    });
  } finally {
    await compute.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});

describe("native ProjectSandbox with real local Container", () => {
  it("cannot complete public HTTPS with native internet disabled", async () => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    try {
      const reply = await stub.runCommand({
        argv: [
          "curl",
          "--silent",
          "--show-error",
          "--fail",
          "--max-time",
          "2",
          "--resolve",
          "registry.npmjs.org:443:104.16.27.34",
          "--output",
          "/dev/null",
          "--write-out",
          "%{http_code}",
          "https://registry.npmjs.org/vite/latest",
        ],
        cwd: "/workspace",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10000,
        maxOutputBytes: 1024,
      });
      expect(reply).toMatchObject({
        kind: "result",
        execution_outcome: "completed",
        timed_out: false,
        truncated: false,
        stdout: "000",
      });
      if (reply.kind !== "result") throw new Error("Native probe not started");
      expect(reply.exit_code).not.toBe(0);
    } finally {
      await stub.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  });

  it("lets idle compute stop without an unconditional monitor or keepalive", async () => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    try {
      await stub.ensureCompute();
      // Native inactivity starts when the DO becomes inactive, not when its
      // last RPC returns. Evict between observations instead of keeping it live.
      await expect
        .poll(
          async () => {
            const observation = await stub.inspectCompute();
            if (observation.status !== "cold")
              await evictDurableObject(rawNativeSandbox(stub));
            return observation;
          },
          { timeout: 10_000, interval: 3_000 },
        )
        .toEqual({ status: "cold" });
    } finally {
      await stub.destroyCompute(reason);
    }
  });
  it("starts, reinitializes around live compute, and destroys only with attribution", async () => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    try {
      expect(
        await nativePhase("initial inspect", () => stub.inspectCompute()),
      ).toEqual({ status: "cold" });
      expect(
        await nativePhase("concurrent ensureCompute", () =>
          Promise.all([stub.ensureCompute(), stub.ensureCompute()]),
        ),
      ).toEqual([{ status: "available" }, { status: "available" }]);
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("native container missing");
          const container = state.container;
          await nativePhase("container exec write", () =>
            withNativeDeadline(Date.now() + 10000, async (signal) => {
              const process = await execNative(
                container,
                [
                  "/bin/sh",
                  "-c",
                  "mkdir /workspace/project; printf retained > /workspace/project/native-proof",
                ],
                {
                  cwd: "/workspace",
                  stdout: "ignore",
                  stderr: "ignore",
                  signal,
                },
              );
              expect(await waitForNative(process.exitCode, signal)).toBe(0);
            }),
          );
          const bytes = await nativePhase("Files read", () =>
            withNativeDeadline(Date.now() + 10000, (signal) =>
              readNativeFile(
                nativeFiles(container),
                "/workspace/project/native-proof",
                100,
                signal,
              ),
            ),
          );
          expect(new TextDecoder().decode(bytes ?? undefined)).toBe("retained");
        },
      );
      await nativePhase("holdWork", () =>
        stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000),
      );
      await nativePhase("DO eviction", () =>
        evictDurableObject(rawNativeSandbox(stub)),
      );
      const fresh = currentNativeSandbox(id);
      expect(
        await nativePhase("fresh inspect", () => fresh.inspectCompute()),
      ).toEqual({ status: "starting" });
      expect(
        await nativePhase("fresh ensureCompute", () => fresh.ensureCompute()),
      ).toEqual({ status: "available" });
      await runInDurableObject(
        rawNativeSandbox(fresh),
        async (_instance, state) => {
          if (!state.container) throw new Error("native container missing");
          const container = state.container;
          await nativePhase("container exec verify", () =>
            withNativeDeadline(Date.now() + 10000, async (signal) => {
              const process = await execNative(
                container,
                [
                  "/bin/sh",
                  "-c",
                  "test $(cat /workspace/project/native-proof) = retained",
                ],
                {
                  cwd: "/workspace",
                  stdout: "ignore",
                  stderr: "ignore",
                  signal,
                },
              );
              expect(await waitForNative(process.exitCode, signal)).toBe(0);
            }),
          );
          expect(
            await nativePhase("alarm observation", () =>
              state.storage.getAlarm(),
            ),
          ).not.toBeNull();
        },
      );
      expect(
        await nativePhase("releaseWork", () =>
          fresh.releaseWork(nativeLeaseToken(id)),
        ),
      ).toBe(true);
    } finally {
      await nativePhase("destroyCompute", () =>
        env.PROJECT_SANDBOX.getByName(id).destroyCompute(reason),
      );
    }
    expect(
      await nativePhase("final cold inspect", () =>
        env.PROJECT_SANDBOX.getByName(id).inspectCompute(),
      ),
    ).toEqual({ status: "cold" });
  });
});

describe("native Project lease recycle fence", () => {
  it("blocks concurrent replacement after expired native admission without destroying compute", async () => {
    const id = newUuidV7();
    const compute = env.PROJECT_SANDBOX.getByName(id);
    const coordinator = env.PROJECT_COORDINATOR.getByName(id);
    try {
      const owner = await coordinator.acquire(
        crypto.randomUUID(),
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      );
      if (owner.status !== "acquired") throw new Error("lease missing");
      await compute.perform(owner.token, "mkdir", ["/workspace"]);
      await runInDurableObject(coordinator, async (_instance, state) => {
        const lease =
          await state.storage.get<
            import("../../../src/sandbox/coordinator-lease.js").LeaseState
          >("lease-queue");
        if (!lease?.active) throw new Error("lease missing");
        lease.active.expiresAt = Date.now() - 1;
        await state.storage.put("lease-queue", lease);
      });
      const replies = await Promise.all([
        coordinator.acquire(
          crypto.randomUUID(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
        coordinator.acquire(
          crypto.randomUUID(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
      ]);
      expect(
        replies.filter((reply) => reply.status === "acquired"),
      ).toHaveLength(0);
      expect(replies).toEqual([
        { status: "recovery_required" },
        { status: "recovery_required" },
      ]);
      expect(await compute.inspectCompute()).not.toEqual({ status: "cold" });
      expect(await compute.inspectDestruction()).toBeNull();
      expect(await coordinator.advanceSourceGeneration(owner.token)).toBeNull();
      expect(
        await compute.perform(owner.token, "mkdir", [
          "/workspace/project/stale",
        ]),
      ).toEqual({ kind: "ownership_revoked" });
      for (const reply of replies)
        if (reply.status === "acquired") await coordinator.release(reply.token);
    } finally {
      await compute.destroyCompute({
        purpose: "cleanup",
        correlationId: crypto.randomUUID(),
      });
    }
  });
});

it.each([
  "primary",
  "primary_and_settlement",
  "success_and_settlement",
  "origin_sink_failed",
])(
  "443 real RPC retains origin cause and settlement state: %s",
  async (scenario) => {
    const id = newUuidV7();
    const compute = env.PROJECT_SANDBOX.getByName(id);
    const authority = env.PROJECT_COORDINATOR.getByName(id);
    const owner = await authority.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + 10_000,
    );
    if (owner.status !== "acquired") throw Error("Missing test owner");
    const sourceRecords: Record<string, unknown>[] = [];
    let restoreOperation = () => {};
    let restoreSettlement = () => {};
    try {
      await runInDurableObject(compute, async (instance) => {
        const previous = instance.mkdir;
        const sink = vi.spyOn(console, "error").mockImplementation((record) => {
          if (scenario === "origin_sink_failed")
            throw Error("origin console unavailable");
          sourceRecords.push(record);
        });
        restoreOperation = () => {
          instance.mkdir = previous;
          sink.mockRestore();
        };
        instance.mkdir = async () => {
          if (scenario === "success_and_settlement") return;
          class NativeFixtureError extends Error {
            name = "NativeFixtureError";
            operatorSummary() {
              return "source method";
            }
            code = "NATIVE_FIXTURE_EIO";
          }
          throw new NativeFixtureError(
            "native fixture read refused token=canary",
            { cause: new Error("distinctive nested filesystem cause") },
          );
        };
      });
      if (
        scenario === "primary_and_settlement" ||
        scenario === "success_and_settlement"
      )
        await runInDurableObject(authority, async (instance) => {
          const prototype = Object.getPrototypeOf(instance);
          const previous = prototype.settleEffect;
          prototype.settleEffect = async () => {
            throw Error("coordinator storage unavailable");
          };
          restoreSettlement = () => {
            prototype.settleEffect = previous;
          };
        });
      // This is the actual RPC rejection, not a direct instance invocation.
      const received = await compute
        .perform(owner.token, "mkdir", ["/workspace/project"])
        .catch((error) => error);
      expect(received).toBeInstanceOf(Error);
      expect(received.nativeOrigin).toMatchObject({
        status: scenario === "origin_sink_failed" ? "not_emitted" : "emitted",
        error_id: expect.any(String),
      });
      const origin = sourceRecords.find(
        (record) => record.event === "platform.error",
      );
      if (scenario === "origin_sink_failed") {
        expect(origin).toBeUndefined();
      } else {
        expect(origin?.error_id).toBe(received.nativeOrigin.error_id);
        expect(JSON.stringify(origin)).toContain(
          scenario === "success_and_settlement"
            ? "project-sandbox.ts"
            : "project-sandbox.runtime.test.ts",
        );
        expect(JSON.stringify(origin)).not.toContain("canary");
        expect(received.stack).not.toBe(origin?.["exception.stacktrace"]);
      }
      if (scenario === "primary" || scenario === "origin_sink_failed") {
        expect(received).toMatchObject({
          name: "NativeFixtureError",
          code: "NATIVE_FIXTURE_EIO",
          cause: { message: "distinctive nested filesystem cause" },
        });
      } else {
        expect(received.code).toBe("workspace.outcome_unknown");
        expect(received.diagnostic.phase).toBe("native.receiver_settlement");
        expect(
          JSON.stringify(
            (await import("../../../src/errors.js")).projectPrivateError(
              received,
            ).evidence,
          ),
        ).toContain("coordinator storage unavailable");
        const effects = await runInDurableObject(
          authority,
          async (_instance, state) =>
            state.storage.get<Record<string, unknown>>("admitted-effects"),
        );
        expect(Object.keys(effects ?? {})).toHaveLength(1);
        if (scenario === "primary_and_settlement") {
          expect(received.cause.cause.message).toContain(
            "native fixture read refused",
          );
          expect(received.cause.cause.code).toBe("NATIVE_FIXTURE_EIO");
          expect(received.cause.errors[1].message).toBe(
            "coordinator storage unavailable",
          );
        }
      }
      expect(received.operatorSummary).toBeUndefined();
      let callerError: unknown;
      try {
        receiveNativeFailure(received);
      } catch (error) {
        callerError = error;
      }
      expect(getDiagnosticContext(callerError)?.origin_error_id).toBe(
        origin?.error_id,
      );
      expect(await compute.inspectCompute()).toEqual({ status: "cold" });
      expect(await compute.inspectDestruction()).toBeNull();
    } finally {
      await runInDurableObject(compute, async () => restoreOperation());
      const effects = await runInDurableObject(
        authority,
        async (_instance, state) => {
          restoreSettlement();
          // Only this synthetic owner's effect is removed after injected work is settled.
          return state.storage.get<Record<string, { token: string }>>(
            "admitted-effects",
          );
        },
      );
      for (const [effect, record] of Object.entries(effects ?? {}))
        if (record.token === owner.token)
          await authority.settleEffect(owner.token, effect, false);
      await authority.release(owner.token, owner.epoch);
    }
  },
);

it("443 actual managed startup retains a redacted missing-module tail", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await sandbox.mkdir("/workspace/project");
    await runInDurableObject(
      rawNativeSandbox(sandbox),
      async (_instance, state) => {
        if (!state.container) throw Error("Missing native container");
        await expect(
          supervisedJson(
            state.container,
            "443-unknown-mode",
            {},
            Date.now() + 10_000,
            4096,
          ),
        ).rejects.toMatchObject({
          message: "Native supervision failed (exit 70): Error: invalid_role",
          exit_code: 70,
          phase: "native.supervisor.exit",
        });
      },
    );
    const written = await sandbox.runCommand({
      argv: [
        "node",
        "-e",
        `require('node:fs').writeFileSync('package.json', JSON.stringify({scripts:{dev:'node startup-fixture.cjs'}}));require('node:fs').writeFileSync('startup-fixture.cjs', "console.error('secret=canary');require('./distinctive-443-missing-module.cjs');");`,
      ],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: Date.now() + 10_000,
      maxOutputBytes: 4096,
    });
    expect(written).toMatchObject({
      exit_code: 0,
      execution_outcome: "completed",
    });
    const error = await startDevServer(sandbox).catch((error) => error);
    expect(error.code).toBe("workspace.unavailable");
    const record = sink.mock.calls
      .map(([record]) => record)
      .find((record) => record.event === "workspace.startup_failed");
    expect(record).toMatchObject({
      startup_diagnostic_id: getDiagnosticContext(error)?.startup_diagnostic_id,
      output_category: "module_missing",
    });
    expect(getDiagnosticContext(error)?.startup_failure_reason).toContain(
      "Cannot find module",
    );
    expect(getDiagnosticContext(error)?.startup_diagnostic_delivery).toBe(
      "emitted",
    );
    expect(record.stderr_tail).toContain(
      "Cannot find module './distinctive-443-missing-module.cjs'",
    );
    expect(JSON.stringify(record)).not.toContain("canary");
    expect(
      new TextEncoder().encode(record.stdout_tail + record.stderr_tail).length,
    ).toBeLessThanOrEqual(4096);
    expect(await sandbox.inspectRole("dev")).toBeNull();
  } finally {
    sink.mockRestore();
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "cleanup",
      correlationId: crypto.randomUUID(),
    });
  }
});

it("453 passive cold observation stays quiet without admitting compute", async () => {
  const id = newUuidV7();
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await compute.observePreparedSource(Date.now() + 10_000)).toBeNull();
    expect(await compute.inspectGeneration(Date.now() + 10_000)).toBeNull();
    expect(await compute.inspectRole("dev")).toBeNull();
    expect(await compute.roleLogs("dev", 1024)).toMatchObject({
      status: "not_running",
      stdout: "",
      stderr: "",
    });
    expect(await compute.inspectCompute()).toEqual({ status: "cold" });
    expect(sink).not.toHaveBeenCalled();
  } finally {
    sink.mockRestore();
  }
});

it("453 passive native identity failure retains origin and caller fallback without repair", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const compute = rawNativeSandbox(sandbox);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await sandbox.mkdir("/workspace/project");
    expect(await compute.inspectRole("dev")).toBeNull();
    const generation = await compute.inspectGeneration(Date.now() + 10_000);
    await runInDurableObject(compute, async (_instance, state) => {
      if (!state.container) throw Error("Missing container");
      const process = await state.container.exec(
        [
          "node",
          "-e",
          `const fs=require('node:fs');const dir='/workspace/.vibeeasy-runtime/${generation}/dev';fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/record.json','{}');`,
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      expect((await process.output()).exitCode).toBe(0);
    });
    for (const failSink of [false, true]) {
      sink.mockClear();
      sink.mockImplementation(() => {
        if (failSink) throw Error("observation sink unavailable");
      });
      const received = await compute.inspectRole("dev").catch((error) => error);
      expect(received.message).toContain("role_identity_unknown");
      expect(received.diagnostic.phase).toBe("native.observation.inspectRole");
      expect(received.nativeOrigin.status).toBe(
        failSink ? "not_emitted" : "emitted",
      );
      if (!failSink) {
        const records = sink.mock.calls
          .map(([record]) => record)
          .filter((record) => record.event === "platform.error");
        expect(records).toHaveLength(1);
        expect(records[0].error_id).toBe(received.nativeOrigin.error_id);
        expect(JSON.stringify(records[0])).toContain("role_identity_unknown");
        expect(JSON.stringify(records[0])).toContain("project-sandbox.ts");
      }
      let caller: unknown;
      try {
        receiveNativeFailure(received);
      } catch (error) {
        caller = error;
      }
      expect(getDiagnosticContext(caller)?.origin_error_id).toBe(
        failSink ? undefined : received.nativeOrigin.error_id,
      );
      expect(await compute.inspectCompute()).toEqual({ status: "available" });
      expect(await compute.inspectGeneration(Date.now() + 10_000)).toBe(
        generation,
      );
      expect(await compute.inspectDestruction()).toBeNull();
    }
  } finally {
    sink.mockRestore();
    await compute.destroyCompute({
      purpose: "cleanup",
      correlationId: crypto.randomUUID(),
    });
  }
});
