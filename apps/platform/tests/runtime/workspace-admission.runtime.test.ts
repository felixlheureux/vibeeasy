import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import { WorkspaceAdmission } from "../../src/sandbox/workspace-admission.js";

const id = () => crypto.randomUUID();
const owner = (projectId: string) => env.PROJECT_SANDBOX.getByName(projectId);

it("makes one durable admission decision and returns current owner evidence while busy", async () => {
  const projectId = id();
  const stub = owner(projectId);
  const claim = (kind: "exec" | "other" = "other") =>
    runInDurableObject(stub, (_instance, state) =>
      new WorkspaceAdmission(state.storage).claim(null, kind),
    );
  const release = (token: string, epoch: number) =>
    runInDurableObject(stub, (_instance, state) =>
      new WorkspaceAdmission(state.storage).release(token, epoch),
    );
  const first = await claim("exec");
  expect(first.status).toBe("admitted");
  if (first.status !== "admitted") throw new Error("admission missing");
  const clock = Date.now();
  vi.setSystemTime(clock + 61_000);
  try {
    const second = await claim("other");
    expect(second).toEqual({ status: "busy", owner: first.owner });
    expect(second.status === "busy" && second.owner.operationId).toBe(
      first.owner.operationId,
    );
  } finally {
    vi.useRealTimers();
  }
  expect(await release(first.owner.token, first.owner.epoch)).toBe(true);
  const next = await claim();
  expect(next.status).toBe("admitted");
  if (next.status !== "admitted")
    throw new Error("successor admission missing");
  expect(next.owner.epoch).toBe(first.owner.epoch + 1);
  expect(await release(next.owner.token, next.owner.epoch)).toBe(true);
});

it("admits only one concurrent contender per Project while isolating other Projects", async () => {
  const first = owner(id());
  const independent = owner(id());
  const claim = (stub: ReturnType<typeof owner>) =>
    runInDurableObject(stub, (_instance, state) =>
      new WorkspaceAdmission(state.storage).claim(null, "other"),
    );
  const release = (
    stub: ReturnType<typeof owner>,
    token: string,
    epoch: number,
  ) =>
    runInDurableObject(stub, (_instance, state) =>
      new WorkspaceAdmission(state.storage).release(token, epoch),
    );
  const [left, right, separate] = await Promise.all([
    claim(first),
    claim(first),
    claim(independent),
  ]);
  expect([left.status, right.status].sort()).toEqual(["admitted", "busy"]);
  expect(separate.status).toBe("admitted");
  const admitted = left.status === "admitted" ? left : right;
  const busy = left.status === "busy" ? left : right;
  if (admitted.status !== "admitted" || busy.status !== "busy")
    throw new Error("concurrent claim results missing");
  expect(busy.owner.token).toBe(admitted.owner.token);
  expect(await release(first, admitted.owner.token, admitted.owner.epoch)).toBe(
    true,
  );
  if (separate.status !== "admitted")
    throw new Error("independent admission missing");
  expect(
    await release(independent, separate.owner.token, separate.owner.epoch),
  ).toBe(true);
});

it("persists native uncertainty across eviction and rejects a stale generation owner", async () => {
  const projectId = id();
  const stub = owner(projectId);
  const generation = id();
  const first = await runInDurableObject(stub, async (_instance, state) => {
    const admission = new WorkspaceAdmission(state.storage);
    const first = await admission.claim(generation, "exec");
    if (first.status !== "admitted") throw new Error("admission missing");
    expect(await admission.beginNative(first.owner.token, generation)).toBe(
      true,
    );
    expect(await admission.pinGeneration(first.owner.token, id())).toBe(false);
    expect(
      await admission.command({
        executionId: id(),
        projectId,
        ownerToken: first.owner.token,
        effectId: id(),
        generation,
        createdAt: Date.now(),
        deadlineMs: Date.now() + 10_000,
        maxOutputBytes: 4096,
      }),
    ).toBe(true);
    expect(await admission.settleNative(first.owner.token, false)).toBe(true);
    expect(await admission.release(first.owner.token, first.owner.epoch)).toBe(
      false,
    );
    return first.owner;
  });
  await evictDurableObject(stub);
  const contender = await runInDurableObject(stub, (_instance, state) =>
    new WorkspaceAdmission(state.storage).claim(null, "other"),
  );
  expect(contender).toMatchObject({
    status: "busy",
    owner: {
      token: first.token,
      epoch: first.epoch,
      nativeActivity: "unknown",
    },
  });
  await runInDurableObject(stub, async (_instance, state) => {
    const admission = new WorkspaceAdmission(state.storage);
    expect(await admission.settleNative(first.token, true)).toBe(true);
  });
  expect(
    await runInDurableObject(stub, (_instance, state) =>
      new WorkspaceAdmission(state.storage).release(first.token, first.epoch),
    ),
  ).toBe(true);
  const next = await runInDurableObject(stub, (_instance, state) =>
    new WorkspaceAdmission(state.storage).claim(null, "other"),
  );
  expect(next.status).toBe("admitted");
  if (next.status !== "admitted")
    throw new Error("successor admission missing");
  await runInDurableObject(stub, async (_instance, state) => {
    const admission = new WorkspaceAdmission(state.storage);
    expect(await admission.current(first.token)).toBeNull();
    expect(await admission.advance(first.token)).toBeNull();
    expect(await admission.advance(next.owner.token)).toBe(1);
    expect(await admission.release(next.owner.token, next.owner.epoch)).toBe(
      true,
    );
  });
});

it("atomically associates a command identity with its native owner", async () => {
  const projectId = id();
  const stub = owner(projectId);
  await runInDurableObject(stub, async (_instance, state) => {
    const admission = new WorkspaceAdmission(state.storage);
    const first = await admission.claim(null, "exec");
    if (first.status !== "admitted") throw new Error("admission missing");
    expect(await admission.beginNative(first.owner.token, null)).toBe(true);
    const executionId = id();
    const generation = id();
    const intent = {
      executionId,
      projectId,
      ownerToken: first.owner.token,
      effectId: id(),
      generation,
      createdAt: Date.now(),
      deadlineMs: Date.now() + 10_000,
      maxOutputBytes: 4096,
    };
    expect(await admission.command(intent)).toBe(true);
    expect(await admission.command(intent)).toBe(false);
    expect(await state.storage.get(`native-command:${executionId}`)).toEqual(
      intent,
    );
    expect((await admission.inspect()).owner?.executionId).toBe(executionId);
    expect(await admission.settleNative(first.owner.token, true)).toBe(true);
    expect(await admission.release(first.owner.token, first.owner.epoch)).toBe(
      true,
    );
  });
});

it("retains an unknown native effect when a second receiver settles", async () => {
  const stub = owner(id());
  await runInDurableObject(stub, async (_instance, state) => {
    const admission = new WorkspaceAdmission(state.storage);
    const claim = await admission.claim(null, "other");
    if (claim.status !== "admitted") throw new Error("admission missing");
    expect(await admission.beginNative(claim.owner.token, null)).toBe(true);
    expect(await admission.beginNative(claim.owner.token, null)).toBe(true);
    expect(await admission.settleNative(claim.owner.token, false)).toBe(true);
    expect(await admission.settleNative(claim.owner.token, true)).toBe(true);
    expect((await admission.inspect()).owner?.nativeActivity).toBe("unknown");
    expect(await admission.release(claim.owner.token, claim.owner.epoch)).toBe(
      false,
    );
  });
});
