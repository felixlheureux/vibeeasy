// Longer than the current bounded Sandbox commands and cold hydration path.
export const LEASE_MS = 15 * 60_000;
export const WAITER_MS = 30 * 60_000;

type Waiter = { ticket: string; expiresAt: number };
type ActiveLease = { ticket: string; token: string; expiresAt: number };
export type LeaseState = { active: ActiveLease | null; waiters: Waiter[] };
export type AcquireResult =
  | { status: "acquired"; token: string; expiresAt: number }
  | { status: "waiting"; position: number; retryAfterMs: number };

/** Pure transition shared by the Durable Object and its deterministic tests. */
export function acquireLease(
  previous: LeaseState,
  ticket: string,
  now: number,
  newToken: () => string,
): { state: LeaseState; result: AcquireResult } {
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const waiters = previous.waiters.filter((waiter) => waiter.expiresAt > now);
  if (active?.ticket === ticket)
    return {
      state: { active, waiters },
      result: {
        status: "acquired",
        token: active.token,
        expiresAt: active.expiresAt,
      },
    };
  if (!waiters.some((waiter) => waiter.ticket === ticket))
    waiters.push({ ticket, expiresAt: now + WAITER_MS });
  if (!active && waiters[0]?.ticket === ticket) {
    waiters.shift();
    const granted = { ticket, token: newToken(), expiresAt: now + LEASE_MS };
    return {
      state: { active: granted, waiters },
      result: {
        status: "acquired",
        token: granted.token,
        expiresAt: granted.expiresAt,
      },
    };
  }
  return {
    state: { active, waiters },
    result: {
      status: "waiting",
      position: waiters.findIndex((waiter) => waiter.ticket === ticket) + 1,
      retryAfterMs: 500,
    },
  };
}

export function releaseLease(
  previous: LeaseState,
  token: string,
  now: number,
): { state: LeaseState; released: boolean } {
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  return {
    state: {
      active: active?.token === token ? null : active,
      waiters: previous.waiters.filter((waiter) => waiter.expiresAt > now),
    },
    released: active?.token === token,
  };
}
