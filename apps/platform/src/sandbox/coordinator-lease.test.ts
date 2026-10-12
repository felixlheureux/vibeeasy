import { DEFAULT_RUNTIME_CONFIG, resolveRuntimeConfig } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import {
  acquireLease,
  emptyState,
  heartbeatLease,
  releaseLease,
} from "./coordinator-lease.js";

const LEASE_MS = DEFAULT_RUNTIME_CONFIG.coordinator.leaseDurationMs;
const WAITER_MS = DEFAULT_RUNTIME_CONFIG.coordinator.waiterDurationMs;

const empty = emptyState;
const token = (value: string) => () => value;

describe("per-Project lease queue", () => {
  it("bounds persisted legacy waiters without mutating previous queue state", () => {
    const previous = {
      ...empty(),
      waiters: [{ ticket: "disconnected", expiresAt: 1_800_000 }],
    };
    const queued = acquireLease(previous, "live", 1_000, token("unused"));
    expect(queued.result).toMatchObject({ status: "waiting", position: 2 });
    expect(queued.state.waiters[0]?.expiresAt).toBe(1_000 + WAITER_MS);
    expect(previous.waiters[0]?.expiresAt).toBe(1_800_000);
    expect(
      acquireLease(queued.state, "live", 1_000 + WAITER_MS, token("lease-1"))
        .result,
    ).toMatchObject({ status: "acquired", token: "lease-1" });
  });
  it("expires a disconnected waiter promptly without expiring an active operation", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const abandoned = acquireLease(
      first.state,
      "abandoned",
      0,
      token("unused"),
    );
    const queued = acquireLease(
      abandoned.state,
      "live",
      WAITER_MS - 1,
      token("unused"),
    );
    const stillRunning = acquireLease(
      queued.state,
      "live",
      WAITER_MS + 1,
      token("unused"),
    );
    expect(stillRunning.result).toMatchObject({
      status: "waiting",
      position: 1,
    });
    expect(stillRunning.state.active?.token).toBe("lease-1");
    expect(stillRunning.state.needsRecycle).toBe(false);
    const released = releaseLease(stillRunning.state, "lease-1", WAITER_MS + 2);
    expect(
      acquireLease(released.state, "live", WAITER_MS + 3, token("lease-2"))
        .result,
    ).toMatchObject({ status: "acquired", token: "lease-2" });
  });

  it("renews a live waiter's FIFO position across multiple waiting periods", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    let queued = acquireLease(first.state, "second", 0, token("unused"));
    queued = acquireLease(queued.state, "third", 0, token("unused"));
    for (const now of [WAITER_MS / 2, WAITER_MS, WAITER_MS * 1.5]) {
      queued = acquireLease(queued.state, "third", now, token("unused"));
      expect(queued.result).toMatchObject({ status: "waiting", position: 2 });
      queued = acquireLease(queued.state, "second", now, token("unused"));
      expect(queued.result).toMatchObject({ status: "waiting", position: 1 });
    }
    const released = releaseLease(queued.state, "lease-1", WAITER_MS * 1.5 + 1);
    expect(
      acquireLease(
        released.state,
        "third",
        WAITER_MS * 1.5 + 2,
        token("unused"),
      ).result,
    ).toMatchObject({ status: "waiting", position: 2 });
    expect(
      acquireLease(
        released.state,
        "second",
        WAITER_MS * 1.5 + 3,
        token("lease-2"),
      ).result,
    ).toMatchObject({ status: "acquired", token: "lease-2" });
  });
  it("serializes concurrent arrivals in FIFO order and grants the waiter after release with monotonic epoch", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const second = acquireLease(first.state, "second", 0, token("lease-2"));
    const third = acquireLease(second.state, "third", 0, token("lease-3"));
    expect(first.result).toEqual({
      status: "acquired",
      token: "lease-1",
      epoch: 1,
      expiresAt: LEASE_MS,
    });
    expect(second.result).toMatchObject({ status: "waiting", position: 1 });
    expect(third.result).toMatchObject({ status: "waiting", position: 2 });

    const released = releaseLease(third.state, "lease-1", 1);
    expect(released.released).toBe(true);
    expect(
      acquireLease(released.state, "third", 2, token("wrong")).result,
    ).toMatchObject({ status: "waiting", position: 2 });
    const secondAcquired = acquireLease(
      released.state,
      "second",
      2,
      token("lease-2"),
    );
    expect(secondAcquired.result).toMatchObject({
      status: "acquired",
      token: "lease-2",
      epoch: 2,
    });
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

  it("marks needsRecycle and returns recycle_pending when active lease expires before clean release", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const abandoned = acquireLease(
      first.state,
      "abandoned",
      0,
      token("unused"),
    );
    const expiry = Math.max(LEASE_MS, WAITER_MS);
    const live = acquireLease(
      abandoned.state,
      "live",
      expiry - 1,
      token("unused"),
    );

    // At LEASE_MS + 1, the first lease has expired without being released
    const expiredAttempt = acquireLease(
      live.state,
      "live",
      expiry + 1,
      token("lease-2"),
    );
    expect(expiredAttempt.result.status).toBe("recycle_pending");
    expect(expiredAttempt.state.needsRecycle).toBe(true);

    // Simulate coordinator recycling the physical sandbox
    const recycledState = { ...expiredAttempt.state, needsRecycle: false };
    const recovered = acquireLease(
      recycledState,
      "live",
      expiry + 2,
      token("lease-2"),
    );
    expect(recovered.result).toMatchObject({
      status: "acquired",
      token: "lease-2",
      epoch: 2,
    });
    expect(recovered.state.waiters).toEqual([]);
    expect(releaseLease(recovered.state, "lease-1", expiry + 3).released).toBe(
      false,
    );
  });

  it("returns the same token and epoch when the owner retries acquire before expiry", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    expect(
      acquireLease(first.state, "first", 100, token("different")).result,
    ).toMatchObject({
      status: "acquired",
      token: "lease-1",
      epoch: 1,
      expiresAt: LEASE_MS,
    });
  });

  it("heartbeat extends active lease expiry and rejects stale tokens", () => {
    const first = acquireLease(empty(), "first", 0, token("lease-1"));
    const hb1 = heartbeatLease(first.state, "lease-1", 10_000);
    expect(hb1.heartbeated).toBe(true);
    expect(hb1.state.active?.expiresAt).toBeGreaterThan(LEASE_MS);

    const hbStale = heartbeatLease(first.state, "stale-token", 10_000);
    expect(hbStale.heartbeated).toBe(false);
  });

  it("uses supplied coordinator timing for grants, retries and heartbeat", () => {
    const timing = resolveRuntimeConfig({
      coordinator: {
        leaseDurationMs: 60_000,
        heartbeatExtensionMs: 45_000,
        clientHeartbeatIntervalMs: 10_000,
        waiterDurationMs: 120_000,
        retryAfterMs: 250,
      },
    }).coordinator;
    const first = acquireLease(empty(), "first", 0, token("lease-1"), timing);
    expect(first.state.active?.expiresAt).toBe(60_000);
    expect(
      acquireLease(first.state, "second", 0, token("lease-2"), timing).result,
    ).toMatchObject({ status: "waiting", retryAfterMs: 250 });
    expect(
      heartbeatLease(first.state, "lease-1", 10_000, timing).state.active
        ?.expiresAt,
    ).toBe(55_000);
  });
});

it("cancels only the exact waiter, preserves FIFO and rejects delayed acquisition", async () => {
  const { cancelLeaseWaiter } = await import("./coordinator-lease.js");
  let state = acquireLease(empty(), "holder", 0, token("holder")).state;
  state = acquireLease(
    state,
    "cancelled",
    1,
    token("unused"),
    undefined,
    1000,
  ).state;
  state = acquireLease(
    state,
    "next",
    2,
    token("unused"),
    undefined,
    1000,
  ).state;
  const cancelled = cancelLeaseWaiter(state, "cancelled", 3, 1000);
  expect(cancelled.state.active).toEqual(state.active);
  expect(cancelled.state.waiters.map((entry) => entry.ticket)).toEqual([
    "next",
  ]);
  expect(state.waiters).toHaveLength(2);
  state = releaseLease(cancelled.state, "holder", 4).state;
  expect(
    acquireLease(state, "cancelled", 5, token("unused"), undefined, 1000).result
      .status,
  ).toBe("cancelled");
  expect(
    acquireLease(state, "next", 5, token("next"), undefined, 1000).result
      .status,
  ).toBe("acquired");
  const late = acquireLease(
    state,
    "cancelled",
    1001,
    token("unused"),
    undefined,
    1000,
  );
  expect(late.result.status).toBe("cancelled");
  expect(late.state.cancelledTickets).toHaveLength(0);
});

it("does not revoke a granted holder when cancellation loses", async () => {
  const { cancelLeaseWaiter } = await import("./coordinator-lease.js");
  const granted = acquireLease(empty(), "holder", 0, token("holder"));
  const cancelled = cancelLeaseWaiter(granted.state, "holder", 1, 1000);
  expect(cancelled.result).toEqual(granted.result);
  expect(cancelled.state).toBe(granted.state);
});

it("removes an expired admission without touching the active holder", () => {
  const holder = acquireLease(empty(), "holder", 0, token("holder"));
  const waiting = acquireLease(
    holder.state,
    "waiting",
    1,
    token("unused"),
    undefined,
    100,
  );
  const expired = acquireLease(
    waiting.state,
    "waiting",
    100,
    token("unused"),
    undefined,
    100,
  );
  expect(expired.result.status).toBe("cancelled");
  expect(expired.state.waiters).toHaveLength(0);
  expect(expired.state.active).toEqual(holder.state.active);
});

it("retains only the latest exact completion, with no evidence for expired or replacement owners", () => {
  const first = acquireLease(empty(), "first", 0, token("one"));
  const released = releaseLease(first.state, "one", 1);
  expect(released.state.completion).toEqual({ token: "one", epoch: 1 });
  const next = acquireLease(released.state, "next", 2, token("two"));
  expect(next.state.completion).toEqual(released.state.completion);
  expect(releaseLease(next.state, "one", 3).state).toEqual(next.state);
  expect(heartbeatLease(next.state, "one", 3).heartbeated).toBe(false);
  const completed = releaseLease(next.state, "two", 4);
  expect(completed.state.completion).toEqual({ token: "two", epoch: 2 });
  const expired = releaseLease(first.state, "one", LEASE_MS);
  expect(expired.released).toBe(false);
  expect(expired.state.completion).toBeUndefined();
});
