import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { withProjectLease } from "../../src/ide/coordinator-client.js";

const ticket = () => crypto.randomUUID();
const coordinator = (id: string) =>
  env.PROJECT_COORDINATOR.get(env.PROJECT_COORDINATOR.idFromName(id));

describe("ProjectCoordinator binding", () => {
  it("rejects invalid admission before changing state", async () => {
    const stub = coordinator(ticket());
    await runInDurableObject(stub, async (instance, state) => {
      await expect(instance.acquire(ticket(), 0, Number.NaN)).rejects.toThrow(
        "Invalid admission deadline",
      );
      const budget = DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
      const deadline = Date.now() + budget * 2;
      const message = "Invalid admission deadline";
      await expect(instance.acquire(ticket(), 0, deadline)).rejects.toThrow(
        message,
      );
      await expect(
        instance.cancelWaiter(ticket(), 0, deadline),
      ).rejects.toThrow(message);
      expect(await state.storage.get("lease-queue")).toBeUndefined();
    });
  });

  it.each(["expired", "revoked"])(
    "refuses an %s token and preserves recycle state on final release",
    async (failure) => {
      const id = ticket();
      const stub = coordinator(id);
      const error = new Error("application failure after ownership lost");
      let token!: string;
      await expect(
        withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
          await runInDurableObject(stub, async (_instance, state) => {
            const lease = await state.storage.get<{
              active: { token: string; expiresAt: number };
            }>("lease-queue");
            if (!lease?.active) throw new Error("lease missing");
            token = lease.active.token;
            if (failure === "expired") {
              lease.active.expiresAt = 0;
              await state.storage.put("lease-queue", lease);
            }
          });
          if (failure === "revoked")
            expect(await stub.revoke(token)).toBe(true);
          throw error;
        }),
      ).rejects.toBe(error);
      expect(await stub.release(token)).toBe(false);
      await runInDurableObject(stub, async (_instance, state) => {
        expect(await state.storage.get("lease-queue")).toMatchObject({
          active: null,
          needsRecycle: true,
          currentEpoch: 1,
        });
      });
    },
  );

  it("releases ordinary application failure without changing source or queue epochs", async () => {
    const id = ticket();
    const stub = coordinator(id);
    const error = new Error("application query failed before provider work");
    await expect(
      withProjectLease(env.PROJECT_COORDINATOR, id, async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    const next = await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (next.status !== "acquired") throw new Error("next lease missing");
    expect(next.epoch).toBe(2);
    expect(await stub.sourceGeneration(next.token)).toBe(0);
    expect(await stub.queueEpoch()).toMatchObject({ epoch: 0 });
    await stub.release(next.token);
  });

  it.each(["absent", "failed"])(
    "refuses final release when durable commit inspection is %s",
    async (inspection) => {
      const id = ticket();
      const stub = coordinator(id);
      const error = new Error("commit response lost");
      await expect(
        withProjectLease(env.PROJECT_COORDINATOR, id, (lease) =>
          lease.effect(
            "durable",
            async () => {
              throw error;
            },
            async () => {
              if (inspection === "failed") throw new Error("inspection lost");
              return null;
            },
          ),
        ),
      ).rejects.toBe(error);
      let token!: string;
      await runInDurableObject(stub, async (_instance, state) => {
        const lease = await state.storage.get<{ active: { token: string } }>(
          "lease-queue",
        );
        if (!lease?.active) throw new Error("Unknown effect lost ownership");
        const effects =
          await state.storage.get<Record<string, { token: string }>>(
            "admitted-effects",
          );
        expect(Object.values(effects ?? {})).toEqual([
          { token: lease.active.token, kind: "durable" },
        ]);
        token = lease.active.token;
      });
      expect(await stub.release(token)).toBe(false);
      await evictDurableObject(stub);
      const reloaded = coordinator(id);
      expect(await reloaded.release(token)).toBe(false);
      expect(await reloaded.revoke(token)).toBe(true);
      expect(
        await reloaded.acquire(
          ticket(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
      ).toEqual({
        status: "effects_pending",
      });
    },
  );

  it("persists queue epochs and rejects tickets from before state recovery", async () => {
    const id = ticket();
    const stub = coordinator(id);
    const first = await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (first.status !== "acquired") throw new Error("lease missing");
    await stub.advanceSourceGeneration(first.token);
    const queued = ticket();
    expect(
      (
        await stub.acquire(
          queued,
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        )
      ).status,
    ).toBe("waiting");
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
    expect(await reloaded.queueEpoch()).toMatchObject({ epoch: 1 });
    expect(
      await reloaded.acquire(
        queued,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toEqual({ status: "cancelled" });
    const fresh = await reloaded.acquire(
      ticket(),
      1,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (fresh.status !== "acquired") throw new Error("fresh lease missing");
    expect(fresh.epoch).toBeGreaterThan(first.epoch);
    expect(await reloaded.sourceGeneration(fresh.token)).toBe(1);
    expect(await reloaded.heartbeat(first.token)).toBe(false);
    await reloaded.release(fresh.token);
    expect(await coordinator(ticket()).queueEpoch()).toMatchObject({
      epoch: 0,
    });
  });
  it("persists source generations across eviction and fences stale lease tokens", async () => {
    const id = ticket();
    const stub = coordinator(id);
    const first = await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (first.status !== "acquired") throw new Error("lease missing");
    expect(await stub.sourceGeneration(first.token)).toBe(0);
    expect(await stub.advanceSourceGeneration(first.token)).toBe(1);
    expect(await stub.release(first.token)).toBe(true);
    expect(await stub.advanceSourceGeneration(first.token)).toBeNull();
    await evictDurableObject(stub);
    const reloaded = coordinator(id);
    const next = await reloaded.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (next.status !== "acquired") throw new Error("next lease missing");
    expect(next.epoch).toBeGreaterThan(first.epoch);
    expect(next.token).not.toBe(first.token);
    expect(await reloaded.sourceGeneration(next.token)).toBe(1);
    expect(await reloaded.advanceSourceGeneration(next.token)).toBe(2);
    await reloaded.release(next.token);
  });

  it("fences browser session publication and clears only the matching generation", async () => {
    const stub = coordinator(ticket());
    const first = await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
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

    const next = await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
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
      stub.acquire(
        firstTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
      stub.acquire(
        secondTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
      stub.acquire(
        thirdTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ]);
    expect(first.status).toBe("acquired");
    expect(second).toMatchObject({ status: "waiting", position: 1 });
    expect(third).toMatchObject({ status: "waiting", position: 2 });
    if (first.status !== "acquired") throw new Error("first lease missing");

    expect(await stub.release(ticket())).toBe(false);
    expect(await stub.release("invalid")).toBe(false);
    expect(await stub.release(first.token)).toBe(true);
    expect(await stub.release(first.token)).toBe(false);

    expect(
      await stub.acquire(
        thirdTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toMatchObject({
      status: "waiting",
      position: 2,
    });
    const next = await stub.acquire(
      secondTicket,
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    expect(next.status).toBe("acquired");
    if (next.status !== "acquired") throw new Error("second lease missing");
    expect(await stub.release(first.token)).toBe(false);
    expect(
      await stub.acquire(
        thirdTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(await stub.release(next.token)).toBe(true);
    expect(
      (
        await stub.acquire(
          thirdTicket,
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        )
      ).status,
    ).toBe("acquired");
  });

  it("persists the queue across eviction and isolates different project IDs", async () => {
    const firstId = ticket();
    const first = coordinator(firstId);
    const other = coordinator(ticket());
    const ownerTicket = ticket();
    const waiterTicket = ticket();
    const lease = await first.acquire(
      ownerTicket,
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    expect(lease.status).toBe("acquired");
    if (lease.status !== "acquired") throw new Error("lease missing");
    expect(
      await first.acquire(
        waiterTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(
      (
        await other.acquire(
          ticket(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        )
      ).status,
    ).toBe("acquired");
    await evictDurableObject(first);
    const reloaded = coordinator(firstId);
    expect(
      await reloaded.acquire(
        ownerTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toMatchObject({
      status: "acquired",
      token: lease.token,
    });
    expect(
      await reloaded.acquire(
        waiterTicket,
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      ),
    ).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(await reloaded.release(lease.token)).toBe(true);
    expect(
      (
        await reloaded.acquire(
          waiterTicket,
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        )
      ).status,
    ).toBe("acquired");
  });

  it("supports heartbeat and handles idle cleanup", async () => {
    const stub = coordinator(ticket());
    const ownerTicket = ticket();
    const lease = await stub.acquire(
      ownerTicket,
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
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
  const first = await stub.acquire(
    ticket(),
    0,
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
  );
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
  expect(
    await stub.acquire(
      waiting,
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    ),
  ).toEqual({ status: "effects_pending" });
  await evictDurableObject(stub);
  stub = coordinator(id);
  expect(await stub.admitEffect(first.token, ticket(), "compute")).toBe(false);
  expect(await stub.settleEffect(ticket(), compute, false)).toBe(false);
  expect(await stub.settleEffect(first.token, compute, true)).toBe(true);
  expect(
    await stub.acquire(
      waiting,
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    ),
  ).toEqual({ status: "effects_pending" });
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

it("persists exact waiter cancellation across eviction and preserves later FIFO callers", async () => {
  const id = ticket();
  const stub = coordinator(id);
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const first = await stub.acquire(ticket(), 0, deadline);
  if (first.status !== "acquired") throw new Error("Missing holder");
  const abandoned = ticket();
  const next = ticket();
  expect((await stub.acquire(abandoned, 0, deadline)).status).toBe("waiting");
  expect((await stub.acquire(next, 0, deadline)).status).toBe("waiting");
  expect(await stub.cancelWaiter(abandoned, 0, deadline)).toEqual({
    status: "cancelled",
  });
  await evictDurableObject(stub);
  const reloaded = coordinator(id);
  expect(await reloaded.acquire(abandoned, 0, deadline)).toEqual({
    status: "cancelled",
  });
  expect(await reloaded.release(first.token)).toBe(true);
  const granted = await reloaded.acquire(next, 0, deadline);
  expect(granted.status).toBe("acquired");
  if (granted.status === "acquired") await reloaded.release(granted.token);
});

it("linearizes cancel/acquire races without deleting an admitted holder", async () => {
  const stub = coordinator(ticket());
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const caller = ticket();
  const [acquired, cancelled] = await Promise.all([
    stub.acquire(caller, 0, deadline),
    stub.cancelWaiter(caller, 0, deadline),
  ]);
  if (acquired.status === "acquired") {
    expect(cancelled).toEqual(acquired);
    const effect = ticket();
    expect(await stub.admitEffect(acquired.token, effect, "durable")).toBe(
      true,
    );
    expect(await stub.cancelWaiter(caller, 0, deadline)).toEqual(acquired);
    expect(await stub.release(acquired.token)).toBe(false);
    await stub.settleEffect(acquired.token, effect, false);
    await stub.release(acquired.token);
  } else {
    expect(acquired.status).toBe("cancelled");
    expect(cancelled.status).toBe("cancelled");
  }
});

it("rejects pre-cancelled and expired tickets and ignores cancellation from an old queue epoch", async () => {
  const stub = coordinator(ticket());
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const cancelled = ticket();
  expect(await stub.cancelWaiter(cancelled, 0, deadline)).toEqual({
    status: "cancelled",
  });
  expect(await stub.acquire(cancelled, 0, deadline)).toEqual({
    status: "cancelled",
  });
  expect(await stub.acquire(ticket(), 0, Date.now() - 1)).toEqual({
    status: "cancelled",
  });
  await runInDurableObject(stub, async (_instance, state) => {
    await state.storage.put("queue-epoch", 1);
  });
  const current = ticket();
  const granted = await stub.acquire(current, 1, deadline);
  if (granted.status !== "acquired")
    throw new Error("Missing new epoch holder");
  const waiter = ticket();
  await stub.acquire(waiter, 1, deadline);
  await stub.cancelWaiter(waiter, 0, deadline);
  await stub.release(granted.token);
  const next = await stub.acquire(waiter, 1, deadline);
  expect(next.status).toBe("acquired");
  if (next.status === "acquired") await stub.release(next.token);
});

it("cancels a recycle-pending waiter without clearing the recycle fence", async () => {
  const stub = coordinator(ticket());
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const holder = await stub.acquire(ticket(), 0, deadline);
  if (holder.status !== "acquired") throw new Error("Missing holder");
  await runInDurableObject(stub, async (_instance, state) => {
    const lease = await state.storage.get("lease-queue");
    await state.storage.put("lease-queue", {
      ...(lease as object),
      needsRecycle: true,
    });
  });
  const waiting = ticket();
  expect((await stub.acquire(waiting, 0, deadline)).status).toBe(
    "recycle_pending",
  );
  await stub.cancelWaiter(waiting, 0, deadline);
  expect(await stub.acquire(waiting, 0, deadline)).toEqual({
    status: "cancelled",
  });
  await runInDurableObject(stub, async (_instance, state) => {
    expect(await state.storage.get("lease-queue")).toMatchObject({
      waiters: [],
      needsRecycle: true,
      active: { token: holder.token },
    });
  });
  await stub.release(holder.token);
});

it("admits a normal queued client within the independent admission budget", async () => {
  const id = ticket();
  const stub = coordinator(id);
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const holder = await stub.acquire(ticket(), 0, deadline);
  if (holder.status !== "acquired") throw new Error("Missing holder");
  const started = Date.now();
  const pending = withProjectLease(
    env.PROJECT_COORDINATOR,
    id,
    async () => "ready",
  );
  try {
    await vi.waitFor(async () => {
      await runInDurableObject(stub, async (_instance, state) => {
        expect(
          (await state.storage.get<LeaseState>("lease-queue"))?.waiters,
        ).toHaveLength(1);
      });
    });
    await stub.release(holder.token);
    expect(await pending).toBe("ready");
    const elapsed = Date.now() - started;
    console.info("Project admission measurement: queued", elapsed);
    expect(elapsed).toBeLessThan(
      DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
  } finally {
    await stub.release(holder.token);
  }
});

it("expires queued admission with a safe error and removes its waiter", async () => {
  const id = ticket();
  const stub = coordinator(id);
  const holder = await stub.acquire(
    ticket(),
    0,
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
  );
  if (holder.status !== "acquired") throw new Error("Missing holder");
  let executed = false;
  try {
    await expect(
      withProjectLease(
        env.PROJECT_COORDINATOR,
        id,
        async () => {
          executed = true;
        },
        {
          ...DEFAULT_RUNTIME_CONFIG.coordinator,
          admissionWaitMs: DEFAULT_RUNTIME_CONFIG.coordinator.retryAfterMs * 2,
        },
      ),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(executed).toBe(false);
    await runInDurableObject(stub, async (_instance, state) => {
      expect(await state.storage.get("lease-queue")).toMatchObject({
        waiters: [],
        active: { token: holder.token },
      });
    });
  } finally {
    await stub.release(holder.token);
  }
});

it("persists exact clean-completion evidence across eviction and successor admission, pruning only on later completion", async () => {
  const id = ticket();
  let stub = coordinator(id);
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const first = await stub.acquire(ticket(), 0, deadline);
  if (first.status !== "acquired") throw new Error("Missing holder");
  expect(await stub.completion(first.token, first.epoch)).toBe(false);
  expect(await stub.release(first.token, first.epoch + 1)).toBe(false);
  const effect = ticket();
  await stub.admitEffect(first.token, effect, "durable");
  expect(await stub.release(first.token, first.epoch)).toBe(false);
  expect(await stub.completion(first.token, first.epoch)).toBe(false);
  await stub.settleEffect(first.token, effect, false);
  expect(await stub.release(first.token, first.epoch)).toBe(true);
  await evictDurableObject(stub);
  stub = coordinator(id);
  for (let i = 0; i < 2; i++)
    expect(await stub.completion(first.token, first.epoch)).toBe(true);
  expect(await stub.completion(first.token, first.epoch + 1)).toBe(false);
  const next = await stub.acquire(ticket(), 0, deadline);
  if (next.status !== "acquired") throw new Error("Missing successor");
  expect(await stub.release(first.token, first.epoch)).toBe(false);
  expect(await stub.heartbeat(first.token)).toBe(false);
  expect(await stub.revoke(first.token)).toBe(false);
  expect(await stub.completion(first.token, first.epoch)).toBe(true);
  expect(await stub.sourceGeneration(next.token)).toBe(0);
  await stub.release(next.token, next.epoch);
  expect(await stub.completion(first.token, first.epoch)).toBe(false);
  expect(await stub.completion(next.token, next.epoch)).toBe(true);
});

it.each([
  "normal",
  "request_lost",
  "reply_lost",
  "expired",
  "observation_lost",
])(
  "reconciles actual coordinator completion without action replay: %s",
  async (failure) => {
    const id = ticket();
    const stub = coordinator(id);
    let admitted: { token: string; epoch: number } | undefined;
    const namespace = {
      idFromName: () => env.PROJECT_COORDINATOR.idFromName(id),
      get: () =>
        new Proxy(stub, {
          get(target, property) {
            if (property === "release")
              return async (token: string, epoch: number) => {
                admitted = { token, epoch };
                if (
                  failure === "request_lost" ||
                  failure === "observation_lost"
                )
                  throw new Error("request lost before commit");
                if (failure === "expired")
                  await runInDurableObject(stub, async (_instance, state) => {
                    const lease =
                      await state.storage.get<LeaseState>("lease-queue");
                    if (!lease?.active) throw new Error("Missing holder");
                    lease.active.expiresAt = 0;
                    await state.storage.put("lease-queue", lease);
                  });
                const released = await target.release(token, epoch);
                if (failure === "reply_lost") {
                  await evictDurableObject(stub);
                  throw new Error("reply lost after commit");
                }
                return released;
              };
            if (property === "completion")
              return async (token: string, epoch: number) => {
                if (failure === "observation_lost")
                  throw new Error("read unavailable");
                return coordinator(id).completion(token, epoch);
              };
            return (...args: unknown[]) =>
              Reflect.get(target, property)(...args);
          },
        }),
    };
    const action = vi.fn(async () => "edited");
    const pending = withProjectLease(namespace as never, id, action);
    if (failure === "normal" || failure === "reply_lost")
      await expect(pending).resolves.toBe("edited");
    else
      await expect(pending).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
    expect(action).toHaveBeenCalledOnce();
    if (!admitted) throw new Error("Missing completion attempt");
    const { token, epoch } = admitted;
    expect(await coordinator(id).completion(token, epoch)).toBe(
      failure === "normal" || failure === "reply_lost",
    );
    // Exact fixture cleanup only; expired test is fenced and owns no compute.
    await coordinator(id).release(token, epoch);
  },
);

it("does not treat absent or legacy coordinator state as completion", async () => {
  const stub = coordinator(ticket());
  expect(await stub.completion(ticket(), 1)).toBe(false);
  await runInDurableObject(stub, async (_instance, state) => {
    await state.storage.put("lease-queue", {
      active: null,
      waiters: [],
      currentEpoch: 1,
      needsRecycle: false,
    });
  });
  expect(await stub.completion(ticket(), 1)).toBe(false);
});

it("persists native participation and blocks expired settled work across eviction", async () => {
  const id = ticket();
  let stub = coordinator(id);
  const deadline =
    Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs;
  const first = await stub.acquire(ticket(), 0, deadline);
  if (first.status !== "acquired") throw Error("Missing holder");
  const effect = ticket();
  expect(await stub.admitEffect(first.token, effect, "compute", true)).toBe(
    true,
  );
  await stub.settleEffect(first.token, effect, false);
  await stub.revoke(first.token);
  expect(await stub.acquire(ticket(), 0, deadline)).toEqual({
    status: "recovery_required",
  });
  const evidence = await stub.inspectSourceRecovery();
  expect(evidence).toMatchObject({
    status: "blocked",
    reason: "native_barrier_required",
    owner: { token: first.token, epoch: first.epoch, nativeEffects: true },
    sourceGeneration: 0,
  });
  await evictDurableObject(stub);
  stub = coordinator(id);
  expect(await stub.inspectSourceRecovery()).toEqual(evidence);
  expect(await stub.acquire(ticket(), 0, deadline)).toEqual({
    status: "recovery_required",
  });
  if (!evidence) throw Error("Missing evidence");
  expect(await stub.admitRecycle(evidence.id)).toBe(false);
  expect(await stub.completeRecycle(evidence.id, ticket())).toBe(false);
  expect(await stub.admitEffect(first.token, ticket(), "compute", true)).toBe(
    false,
  );
  await expect(
    withProjectLease(env.PROJECT_COORDINATOR, id, async () => "unexpected"),
  ).rejects.toMatchObject({
    code: "workspace.recovery_required",
    definition: { retry: "inspect_first" },
  });
});

it("missing legacy owner evidence blocks recovery without inventing no-work proof", async () => {
  const stub = coordinator(ticket());
  await runInDurableObject(stub, async (_instance, state) => {
    await state.storage.put("lease-queue", {
      active: null,
      waiters: [],
      currentEpoch: 1,
      needsRecycle: true,
    });
  });
  expect(
    await stub.acquire(
      ticket(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    ),
  ).toEqual({ status: "recovery_required" });
  expect(await stub.inspectSourceRecovery()).toMatchObject({
    status: "blocked",
    reason: "native_barrier_required",
  });
});
