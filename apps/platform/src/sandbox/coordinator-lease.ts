// Longer than the current bounded Sandbox commands and cold hydration path.
export const LEASE_MS = 15 * 60_000;
export const HEARTBEAT_EXTENSION_MS = 15 * 60_000;
export const WAITER_MS = 30 * 60_000;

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
): { state: LeaseState; result: AcquireResult } {
  // If active lease expired before clean release, physical compute was active and needs recycle
  const activeExpired =
    previous.active !== null && previous.active.expiresAt <= now;
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const needsRecycle = previous.needsRecycle || activeExpired;

  const waiters = previous.waiters.filter((waiter) => waiter.expiresAt > now);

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

  if (!waiters.some((waiter) => waiter.ticket === ticket)) {
    waiters.push({ ticket, expiresAt: now + WAITER_MS });
  }

  // If physical recycle is required, do NOT grant next lease until recycled
  if (needsRecycle) {
    return {
      state: { ...previous, active, waiters, needsRecycle },
      result: {
        status: "recycle_pending",
        retryAfterMs: 500,
      },
    };
  }

  if (!active && waiters[0]?.ticket === ticket) {
    waiters.shift();
    const nextEpoch = (previous.currentEpoch || 0) + 1;
    const granted: ActiveLease = {
      ticket,
      token: newToken(),
      epoch: nextEpoch,
      expiresAt: now + LEASE_MS,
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
      retryAfterMs: 500,
    },
  };
}

export function heartbeatLease(
  previous: LeaseState,
  token: string,
  now: number,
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
    expiresAt: now + HEARTBEAT_EXTENSION_MS,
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
