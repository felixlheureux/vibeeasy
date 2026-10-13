import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { withProjectLease } from "../../../src/ide/coordinator-client.js";
import type { LeaseState } from "../../../src/sandbox/coordinator-lease.js";
import { execNative, waitForNative } from "../../../src/sandbox/native-exec.js";
import {
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { withNativeDeadline } from "../../../src/sandbox/native-process.js";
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
