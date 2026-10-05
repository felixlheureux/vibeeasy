import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";

type CoordinatorTiming = RuntimeConfig["coordinator"];

export type Waiter = { ticket: string; expiresAt: number };
export type ActiveLease = {
  ticket: string;
  token: string;
  epoch: number;
  expiresAt: number;
};
export type LeaseState = {
  active: ActiveLease | null;
  waiters: Waiter[];
  currentEpoch: number;
  needsRecycle: boolean;
};

export type AcquireResult =
  | { status: "acquired"; token: string; epoch: number; expiresAt: number }
  | { status: "effects_pending" }
  | { status: "cancelled" }
  | { status: "recycle_pending"; retryAfterMs: number }
  | { status: "waiting"; position: number; retryAfterMs: number };

export const emptyState = (): LeaseState => ({
  active: null,
  waiters: [],
  currentEpoch: 0,
  needsRecycle: false,
});

/** Pure transition shared by the Durable Object and its deterministic tests. */
export function acquireLease(
  previous: LeaseState,
  ticket: string,
  now: number,
  newToken: () => string,
  timing: CoordinatorTiming = DEFAULT_RUNTIME_CONFIG.coordinator,
): { state: LeaseState; result: AcquireResult } {
  // If active lease expired before clean release, physical compute was active and needs recycle
  const activeExpired =
    previous.active !== null && previous.active.expiresAt <= now;
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const needsRecycle = previous.needsRecycle || activeExpired;

  const waiters = previous.waiters
    .filter((waiter) => waiter.expiresAt > now)
    .map((waiter) => ({
      ...waiter,
      // Bound entries persisted under an older, longer waiting-entry policy.
      expiresAt: Math.min(waiter.expiresAt, now + timing.waiterDurationMs),
    }));

  if (active?.ticket === ticket) {
    return {
      state: { ...previous, active, waiters, needsRecycle },
      result: {
        status: "acquired",
        token: active.token,
        epoch: active.epoch,
        expiresAt: active.expiresAt,
      },
    };
  }

  const waiting = waiters.find((waiter) => waiter.ticket === ticket);
  if (waiting) {
    // Polling proves this caller still owns its place in the queue. A lost
    // connection must not leave a long-lived FIFO barrier for later callers.
    waiting.expiresAt = now + timing.waiterDurationMs;
  } else {
    waiters.push({ ticket, expiresAt: now + timing.waiterDurationMs });
  }

  // If physical recycle is required, do NOT grant next lease until recycled
  if (needsRecycle) {
    return {
      state: { ...previous, active, waiters, needsRecycle },
      result: {
        status: "recycle_pending",
        retryAfterMs: timing.retryAfterMs,
      },
    };
  }

  if (!active && waiters[0]?.ticket === ticket) {
    waiters.shift();
    const nextEpoch = (previous.currentEpoch || 0) + 1;
    if (!Number.isSafeInteger(nextEpoch))
      throw new Error("project_lease_epoch_exhausted");
    const granted: ActiveLease = {
      ticket,
      token: newToken(),
      epoch: nextEpoch,
      expiresAt: now + timing.leaseDurationMs,
    };
    return {
      state: {
        active: granted,
        waiters,
        currentEpoch: nextEpoch,
        needsRecycle: false,
      },
      result: {
        status: "acquired",
        token: granted.token,
        epoch: granted.epoch,
        expiresAt: granted.expiresAt,
      },
    };
  }

  return {
    state: { ...previous, active, waiters, needsRecycle },
    result: {
      status: "waiting",
      position: waiters.findIndex((waiter) => waiter.ticket === ticket) + 1,
      retryAfterMs: timing.retryAfterMs,
    },
  };
}

export function heartbeatLease(
  previous: LeaseState,
  token: string,
  now: number,
  timing: CoordinatorTiming = DEFAULT_RUNTIME_CONFIG.coordinator,
): { state: LeaseState; heartbeated: boolean } {
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const activeExpired =
    previous.active !== null && previous.active.expiresAt <= now;
  const needsRecycle = previous.needsRecycle || activeExpired;

  if (!active || active.token !== token) {
    return {
      state: {
        ...previous,
        active,
        needsRecycle,
      },
      heartbeated: false,
    };
  }

  const updatedActive: ActiveLease = {
    ...active,
    expiresAt: now + timing.heartbeatExtensionMs,
  };

  return {
    state: {
      ...previous,
      active: updatedActive,
      needsRecycle,
    },
    heartbeated: true,
  };
}

export function releaseLease(
  previous: LeaseState,
  token: string,
  now: number,
): { state: LeaseState; released: boolean } {
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const isHolder = active?.token === token;
  const activeExpired =
    previous.active !== null && previous.active.expiresAt <= now;
  const needsRecycle = previous.needsRecycle || (activeExpired && !isHolder);

  return {
    state: {
      ...previous,
      active: isHolder ? null : active,
      waiters: previous.waiters.filter((waiter) => waiter.expiresAt > now),
      needsRecycle,
    },
    released: isHolder,
  };
}
