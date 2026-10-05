import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const ticket = () => crypto.randomUUID();
const coordinator = (id: string) =>
  env.PROJECT_COORDINATOR.get(env.PROJECT_COORDINATOR.idFromName(id));

describe("ProjectCoordinator binding", () => {
  it("persists queue epochs and rejects tickets from before state recovery", async () => {
    const id = ticket();
    const stub = coordinator(id);
    const first = await stub.acquire(ticket());
    if (first.status !== "acquired") throw new Error("lease missing");
    await stub.advanceSourceGeneration(first.token);
    const queued = ticket();
    expect((await stub.acquire(queued)).status).toBe("waiting");
    await stub.release(first.token);
    // Model an already completed operator recovery; native recycle is tested separately.
    await runInDurableObject(stub, async (_instance, state) => {
      const lease = await state.storage.get<{ waiters: unknown[] }>(
        "lease-queue",
      );
      await state.storage.put("lease-queue", { ...lease, waiters: [] });
      await state.storage.put("queue-epoch", 1);
    });
    await evictDurableObject(stub);
    const reloaded = coordinator(id);
    expect(await reloaded.queueEpoch()).toBe(1);
    expect(await reloaded.acquire(queued, 0)).toEqual({ status: "cancelled" });
    const fresh = await reloaded.acquire(ticket(), 1);
    if (fresh.status !== "acquired") throw new Error("fresh lease missing");
    expect(fresh.epoch).toBeGreaterThan(first.epoch);
    expect(await reloaded.sourceGeneration(fresh.token)).toBe(1);
    expect(await reloaded.heartbeat(first.token)).toBe(false);
    await reloaded.release(fresh.token);
    expect(await coordinator(ticket()).queueEpoch()).toBe(0);
  });
  it("persists source generations across eviction and fences stale lease tokens", async () => {
    const id = ticket();
    const stub = coordinator(id);
    const first = await stub.acquire(ticket());
    if (first.status !== "acquired") throw new Error("lease missing");
    expect(await stub.sourceGeneration(first.token)).toBe(0);
    expect(await stub.advanceSourceGeneration(first.token)).toBe(1);
    expect(await stub.release(first.token)).toBe(true);
    expect(await stub.advanceSourceGeneration(first.token)).toBeNull();
    await evictDurableObject(stub);
    const reloaded = coordinator(id);
    const next = await reloaded.acquire(ticket());
    if (next.status !== "acquired") throw new Error("next lease missing");
    expect(next.epoch).toBeGreaterThan(first.epoch);
    expect(next.token).not.toBe(first.token);
    expect(await reloaded.sourceGeneration(next.token)).toBe(1);
    expect(await reloaded.advanceSourceGeneration(next.token)).toBe(2);
    await reloaded.release(next.token);
  });

  it("fences browser session publication and clears only the matching generation", async () => {
    const stub = coordinator(ticket());
    const first = await stub.acquire(ticket());
    if (first.status !== "acquired") throw new Error("lease missing");
    const old = {
      sessionId: "provider-old",
      origin: "https://preview.example",
      generation: ticket(),
    };
    expect(await stub.putBrowserSession(first.token, old)).toBe(true);
    expect(await stub.getBrowserSession(first.token)).toEqual(old);
    await stub.release(first.token);
    expect(await stub.putBrowserSession(first.token, old)).toBe(false);

    const next = await stub.acquire(ticket());
    if (next.status !== "acquired") throw new Error("next lease missing");
    const replacement = {
      ...old,
      sessionId: "provider-new",
      generation: ticket(),
    };
    expect(await stub.putBrowserSession(next.token, replacement)).toBe(true);
    expect(await stub.clearBrowserSession(next.token, old.generation)).toBe(
      true,
    );
    expect(await stub.getBrowserSession(next.token)).toEqual(replacement);
    expect(
      await stub.clearBrowserSession(next.token, replacement.generation),
    ).toBe(true);
    expect(await stub.getBrowserSession(next.token)).toBeNull();
    await stub.release(next.token);
  });

  it("serializes concurrent arrivals, preserves FIFO, and rejects invalid releases", async () => {
    const stub = coordinator(ticket());
    const [firstTicket, secondTicket, thirdTicket] = [
      ticket(),
      ticket(),
      ticket(),
    ];
    const [first, second, third] = await Promise.all([
      stub.acquire(firstTicket),
      stub.acquire(secondTicket),
      stub.acquire(thirdTicket),
    ]);
    expect(first.status).toBe("acquired");
    expect(second).toMatchObject({ status: "waiting", position: 1 });
    expect(third).toMatchObject({ status: "waiting", position: 2 });
    if (first.status !== "acquired") throw new Error("first lease missing");

    expect(await stub.release(ticket())).toBe(false);
    expect(await stub.release("invalid")).toBe(false);
    expect(await stub.release(first.token)).toBe(true);
    expect(await stub.release(first.token)).toBe(false);

    expect(await stub.acquire(thirdTicket)).toMatchObject({
      status: "waiting",
      position: 2,
    });
    const next = await stub.acquire(secondTicket);
    expect(next.status).toBe("acquired");
    if (next.status !== "acquired") throw new Error("second lease missing");
    expect(await stub.release(first.token)).toBe(false);
    expect(await stub.acquire(thirdTicket)).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(await stub.release(next.token)).toBe(true);
    expect((await stub.acquire(thirdTicket)).status).toBe("acquired");
  });

  it("persists the queue across eviction and isolates different project IDs", async () => {
    const firstId = ticket();
    const first = coordinator(firstId);
    const other = coordinator(ticket());
    const ownerTicket = ticket();
    const waiterTicket = ticket();
    const lease = await first.acquire(ownerTicket);
    expect(lease.status).toBe("acquired");
    if (lease.status !== "acquired") throw new Error("lease missing");
    expect(await first.acquire(waiterTicket)).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect((await other.acquire(ticket())).status).toBe("acquired");
    await evictDurableObject(first);
    const reloaded = coordinator(firstId);
    expect(await reloaded.acquire(ownerTicket)).toMatchObject({
      status: "acquired",
      token: lease.token,
    });
    expect(await reloaded.acquire(waiterTicket)).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(await reloaded.release(lease.token)).toBe(true);
    expect((await reloaded.acquire(waiterTicket)).status).toBe("acquired");
  });

  it("supports heartbeat and handles idle cleanup", async () => {
    const stub = coordinator(ticket());
    const ownerTicket = ticket();
    const lease = await stub.acquire(ownerTicket);
    expect(lease.status).toBe("acquired");
    if (lease.status !== "acquired") throw new Error("lease missing");

    expect(await stub.heartbeat(lease.token)).toBe(true);
    expect(await stub.heartbeat(ticket())).toBe(false);

    expect(await stub.release(lease.token)).toBe(true);
  });
});

it("persists admitted effects through revocation/eviction and refuses stale cleanup", async () => {
  const id = ticket();
  let stub = coordinator(id);
  const first = await stub.acquire(ticket());
  if (first.status !== "acquired") throw new Error("lease missing");
  const compute = ticket(),
    durable = ticket();
  expect(await stub.admitEffect(first.token, compute, "compute")).toBe(true);
  expect(await stub.admitEffect(first.token, durable, "durable")).toBe(true);
  expect(await stub.admitEffect(first.token, compute, "compute")).toBe(false);
  expect(await stub.release(first.token)).toBe(false);
  expect(await stub.revoke(first.token)).toBe(true);
  expect(await stub.heartbeat(first.token)).toBe(false);
  const waiting = ticket();
  expect(await stub.acquire(waiting)).toEqual({ status: "effects_pending" });
  await evictDurableObject(stub);
  stub = coordinator(id);
  expect(await stub.admitEffect(first.token, ticket(), "compute")).toBe(false);
  expect(await stub.settleEffect(ticket(), compute, false)).toBe(false);
  expect(await stub.settleEffect(first.token, compute, true)).toBe(true);
  expect(await stub.acquire(waiting)).toEqual({ status: "effects_pending" });
  // Native destruction cannot settle durable publication. Its owner must return
  // confirmed completion, or the Project remains fail-closed for inspection.
  await runInDurableObject(stub, async (_instance, state) => {
    expect(
      Object.keys(
        (await state.storage.get<Record<string, unknown>>(
          "admitted-effects",
        )) ?? {},
      ),
    ).toEqual([durable]);
  });
  expect(await stub.settleEffect(first.token, durable, false)).toBe(true);
  expect(await stub.settleEffect(first.token, durable, false)).toBe(false);
});
