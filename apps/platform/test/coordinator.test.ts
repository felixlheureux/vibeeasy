import { describe, expect, it } from "vitest";
import { AppCoordinator } from "../src/sandbox/coordinator.js";
import {
  acquireLease,
  LEASE_MS,
  type LeaseState,
  releaseLease,
  WAITER_MS,
} from "../src/sandbox/coordinator-lease.js";

const empty = (): LeaseState => ({ active: null, waiters: [] });
const token = (value: string) => () => value;

describe("per-app lease queue", () => {
  it("serializes concurrent RPC acquires through Durable Object storage", async () => {
    const values = new Map<string, unknown>();
    let pending = Promise.resolve();
    const storage = {
      transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
        const prior = pending;
        let done!: () => void;
        pending = new Promise<void>((resolve) => {
          done = resolve;
        });
        await prior;
        try {
          return await fn({
            get: async (key: string) => values.get(key),
            put: async (key: string, value: unknown) => {
              values.set(key, value);
            },
          });
        } finally {
          done();
        }
      },
    };
    const coordinator = new AppCoordinator(
      { storage } as unknown as DurableObjectState,
      {} as never,
    );
    const tickets = [crypto.randomUUID(), crypto.randomUUID()] as const;
    const [first, second] = await Promise.all([
      coordinator.acquire(tickets[0]),
      coordinator.acquire(tickets[1]),
    ]);
    expect(first.status).toBe("acquired");
    expect(second).toMatchObject({ status: "waiting", position: 1 });
    if (first.status !== "acquired")
      throw new Error("first caller was not granted");
    expect(await coordinator.release(crypto.randomUUID())).toBe(false);
    expect((await coordinator.acquire(tickets[1])).status).toBe("waiting");
    expect(await coordinator.release(first.token)).toBe(true);
    expect((await coordinator.acquire(tickets[1])).status).toBe("acquired");
    expect(await coordinator.release(first.token)).toBe(false);
  });

  it("serializes concurrent arrivals in FIFO order and grants the waiter after release", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const second = acquireLease(first.state, "second", 0, token("lease-2"));
    const third = acquireLease(second.state, "third", 0, token("lease-3"));
    expect(first.result).toEqual({
      status: "acquired",
      token: "lease-1",
      expiresAt: LEASE_MS,
    });
    expect(second.result).toMatchObject({ status: "waiting", position: 1 });
    expect(third.result).toMatchObject({ status: "waiting", position: 2 });

    const released = releaseLease(third.state, "lease-1", 1);
    expect(released.released).toBe(true);
    expect(
      acquireLease(released.state, "third", 2, token("wrong")).result,
    ).toMatchObject({ status: "waiting", position: 2 });
    expect(
      acquireLease(released.state, "second", 2, token("lease-2")).result,
    ).toMatchObject({ status: "acquired", token: "lease-2" });
  });

  it("rejects invalid and double release without unlocking the next lease", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const queued = acquireLease(first.state, "second", 0, token("lease-2"));
    const invalid = releaseLease(queued.state, "wrong", 1);
    expect(invalid.released).toBe(false);
    expect(
      acquireLease(invalid.state, "second", 2, token("lease-2")).result.status,
    ).toBe("waiting");
    const released = releaseLease(invalid.state, "lease-1", 3);
    const granted = acquireLease(released.state, "second", 4, token("lease-2"));
    expect(releaseLease(granted.state, "lease-1", 5)).toMatchObject({
      released: false,
    });
    expect(granted.state.active?.token).toBe("lease-2");
  });

  it("recovers an expired lease and removes abandoned waiters", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const abandoned = acquireLease(
      first.state,
      "abandoned",
      0,
      token("unused"),
    );
    const live = acquireLease(
      abandoned.state,
      "live",
      WAITER_MS - 1,
      token("unused"),
    );
    const recovered = acquireLease(
      live.state,
      "live",
      WAITER_MS + 1,
      token("lease-2"),
    );
    expect(recovered.result).toMatchObject({
      status: "acquired",
      token: "lease-2",
    });
    expect(recovered.state.waiters).toEqual([]);
    expect(
      releaseLease(recovered.state, "lease-1", WAITER_MS + 2).released,
    ).toBe(false);
  });

  it("returns the same token when the owner retries acquire before expiry", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    expect(
      acquireLease(first.state, "first", 100, token("different")).result,
    ).toMatchObject({
      status: "acquired",
      token: "lease-1",
      expiresAt: LEASE_MS,
    });
  });
});
