import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";

type CoordinatorTiming = RuntimeConfig["coordinator"];

export type Waiter = { ticket: string; expiresAt: number };
export type ActiveLease = {
  ticket: string;
  token: string;
  epoch: number;
  expiresAt: number;
  /** Absence is legacy/unknown, never proof that no native receiver ran. */
  nativeEffects?: boolean;
};
export type LeaseState = {
  active: ActiveLease | null;
  waiters: Waiter[];
  currentEpoch: number;
  needsRecycle: boolean;
  cancelledTickets?: Waiter[];
  /** One latest clean completion; superseded evidence never implies success. */
  completion?: { token: string; epoch: number };
  recoveryOwner?: Pick<ActiveLease, "token" | "epoch" | "nativeEffects">;
};

export type AcquireResult =
  | { status: "acquired"; token: string; epoch: number; expiresAt: number }
  | { status: "effects_pending" }
  | { status: "recovery_required"; failure?: Error }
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
  admissionDeadline = Number.POSITIVE_INFINITY,
): { state: LeaseState; result: AcquireResult } {
  const cancelledTickets = (previous.cancelledTickets ?? []).filter(
    (entry) => entry.expiresAt > now,
  );
  previous = { ...previous, cancelledTickets };
  if (
    admissionDeadline <= now ||
    cancelledTickets.some((entry) => entry.ticket === ticket)
  ) {
    return {
      state: {
        ...previous,
        waiters: previous.waiters.filter(
          (entry) => entry.ticket !== ticket && entry.expiresAt > now,
        ),
      },
      result: { status: "cancelled" },
    };
  }
  // Expiry revokes admission. It never proves physical execution stopped.
  const activeExpired =
    previous.active !== null && previous.active.expiresAt <= now;
  const active =
    previous.active && previous.active.expiresAt > now ? previous.active : null;
  const needsRecycle = previous.needsRecycle || activeExpired;
  if (activeExpired && !previous.recoveryOwner && previous.active)
    previous = { ...previous, recoveryOwner: previous.active };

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
    waiting.expiresAt = Math.min(
      admissionDeadline,
      now + timing.waiterDurationMs,
    );
  } else {
    waiters.push({
      ticket,
      expiresAt: Math.min(admissionDeadline, now + timing.waiterDurationMs),
    });
  }

  // Recovery must establish settlement without destroying potentially newer files.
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
      nativeEffects: false,
    };
    return {
      state: {
        ...previous,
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
  if (activeExpired && !previous.recoveryOwner && previous.active)
    previous = { ...previous, recoveryOwner: previous.active };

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
  if (
    (activeExpired || needsRecycle) &&
    !previous.recoveryOwner &&
    previous.active
  )
    previous = { ...previous, recoveryOwner: previous.active };

  return {
    state: {
      ...previous,
      active: isHolder ? null : active,
      completion: isHolder
        ? { token, epoch: active.epoch }
        : previous.completion,
      waiters: previous.waiters.filter((waiter) => waiter.expiresAt > now),
      needsRecycle,
    },
    released: isHolder,
  };
}

/** Exact pre-admission cancellation; an already granted holder is never removed. */
export function cancelLeaseWaiter(
  previous: LeaseState,
  ticket: string,
  now: number,
  admissionDeadline: number,
): { state: LeaseState; result: AcquireResult } {
  if (previous.active?.ticket === ticket && previous.active.expiresAt > now) {
    return {
      state: previous,
      result: {
        status: "acquired",
        token: previous.active.token,
        epoch: previous.active.epoch,
        expiresAt: previous.active.expiresAt,
      },
    };
  }
  const cancelledTickets = (previous.cancelledTickets ?? []).filter(
    (entry) => entry.expiresAt > now && entry.ticket !== ticket,
  );
  // Keep the tombstone until the original absolute deadline. Delayed RPCs carry
  // that same deadline and are rejected after it, even once the record is pruned.
  if (admissionDeadline > now)
    cancelledTickets.push({ ticket, expiresAt: admissionDeadline });
  return {
    state: {
      ...previous,
      cancelledTickets,
      waiters: previous.waiters.filter(
        (entry) => entry.ticket !== ticket && entry.expiresAt > now,
      ),
    },
    result: { status: "cancelled" },
  };
}
