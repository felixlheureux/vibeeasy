import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { expect, inject, it, vi } from "vitest";
import {
  type SourceGenerationLease,
  withProjectLease,
} from "../../../src/ide/coordinator-client.js";
import { DevelopmentCheckpointLedger } from "../../../src/ide/development-checkpoints.js";
import { nativeFiles } from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";

const encoder = new TextEncoder();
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
  const lease = await authority(id).acquire(ticket);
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
  const a = withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
    await lease.current();
    old = getProjectSandbox(env, id);
    await old.mkdir("/workspace/project");
    // Existing source is settled before the suspended continuation.
    await old.writeSource(
      "/workspace/project/value",
      encoder.encode("A"),
      Date.now() + 10_000,
    );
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
    expect(await authority(id).acquire(waiting)).toEqual({
      status: "effects_pending",
    });
    await evictDurableObject(authority(id));
    expect(await authority(id).acquire(waiting)).toEqual({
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
    const b = await owner(id, waiting);
    await raw(id).perform(b.token, "ensureCompute", []);
    expect(await raw(id).inspectGeneration(Date.now() + 10_000)).not.toBe(
      originalGeneration,
    );
    await expect(
      raw(id).perform(a.token, "runCommand", [command(["touch", "stale"])]),
    ).resolves.toEqual({ kind: "ownership_revoked" });
    await authority(id).release(b.token);
  } finally {
    await destroy(id);
    await call.catch(() => {});
  }
});

it("serializes late publication and PostgreSQL finalization, including a committed lost response", async () => {
  const db = createDb(inject("databaseUrl"));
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
  const publication = vi.fn(async () => {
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
    await db
      .insert(schema.projects)
      .values({ id, workspaceId, name: "Fence fixture", slug: "fence" });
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
    a = withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
      oldLease = lease;
      staged = await lease.effect("durable", () =>
        ledger.stage(id, sha, snapshotId),
      );
      await runInDurableObject(authority(id), async (_instance, state) => {
        const ownership = await state.storage.get<{
          active: { token: string };
        }>("lease-queue");
        if (!ownership?.active) throw new Error("lease missing");
        oldToken = ownership.active.token;
      });
      await lease.effect("durable", publication);
      return lease.effect("durable", () => ledger.finalize(id, staged.id));
    });
    const rejected = expect(a).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    await entered.wait;
    await authority(id).revoke(oldToken);
    expect(await authority(id).acquire(crypto.randomUUID())).toEqual({
      status: "effects_pending",
    });
    const [before] = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id));
    expect(before?.currentDevelopmentCheckpointId).toBeNull();
    resume.open();
    await rejected;
    expect(publication).toHaveBeenCalledOnce();
    // B recovers exactly the observed published pair. No source re-publication.
    await withProjectLease(env.PROJECT_COORDINATOR, id, async (lease) => {
      const recovered = await lease.effect("durable", () =>
        ledger.resolveForRestore(id, sha, async (snapshot) => {
          expect(snapshot).toBe(snapshotId);
        }),
      );
      expect(recovered?.id).toBe(staged.id);
      const newer = await lease.effect("durable", () =>
        ledger.stage(id, newerSha, snapshotId),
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
      sourceSha: newerSha,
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
    await db.$client.end();
  }
});
