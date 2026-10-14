import type { RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { AcquireResult } from "../sandbox/coordinator-lease.js";
import { receiveNativeFailure } from "../sandbox/native-error.js";
import { ownershipLost } from "./project-operation.js";

type Granted = Extract<AcquireResult, { status: "acquired" }>;

/** Shared Project workspace admission. Request cancellation ends at grant. */
export async function acquireProjectLease(
  namespace: Env["PROJECT_COORDINATOR"],
  projectId: string,
  timing: RuntimeConfig["coordinator"],
  signal?: AbortSignal,
  retainCleanup?: (pending: Promise<void>) => void,
): Promise<Granted> {
  let admissionFailure: unknown;
  const unavailable = () =>
    new VibeEasyError("workspace.unavailable", {
      cause:
        admissionFailure instanceof Error
          ? admissionFailure
          : new Error("project_admission_stopped"),
    });
  if (signal?.aborted) throw unavailable();
  const fresh = () => namespace.get(namespace.idFromName(projectId));
  const ticket = crypto.randomUUID();
  const localDeadline = Date.now() + timing.admissionWaitMs;
  let cancelAdmission: (() => Promise<Granted>) | undefined;
  let stop!: () => void;
  const stopped = new Promise<null>((resolve) => {
    stop = () => {
      resolve(null);
      const pending = cancelAdmission?.();
      if (pending) {
        const settled = pending.then(
          () => {},
          () => {},
        );
        retainCleanup?.(settled);
      }
    };
  });
  const timer = setTimeout(stop, timing.admissionWaitMs);
  signal?.addEventListener("abort", stop, { once: true });
  let delayTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const window = await Promise.race([
      fresh()
        .queueEpoch()
        .catch((error: unknown) => {
          admissionFailure ??= error;
          return null;
        }),
      stopped,
    ]);
    if (window === null) throw unavailable();
    const epoch = window.epoch;
    // Lookup/transport time consumes the original local budget. Translate only
    // its remainder onto the coordinator's clock, once; polls never renew it.
    const deadline = window.now + Math.max(0, localDeadline - Date.now());
    let cancellation: Promise<Granted> | undefined;
    const cancel = (): Promise<Granted> => (cancellation ??= cancelOnce());
    const cancelOnce = async (): Promise<Granted> => {
      // One exact cancellation attempt. A lost response cannot authorize work.
      // Bound cleanup by the poll interval; waiter TTL and absolute deadline
      // remain the durable fallback, without automatic mutation replay.
      let stopCleanup!: () => void;
      const cleanupExpired = new Promise<null>((resolve) => {
        stopCleanup = () => resolve(null);
      });
      const cleanupTimer = setTimeout(stopCleanup, timing.retryAfterMs);
      try {
        const result = await Promise.race([
          fresh()
            .cancelWaiter(ticket, epoch, deadline)
            .catch((error: unknown) => {
              admissionFailure ??= error;
              return null;
            }),
          cleanupExpired,
        ]);
        if (result?.status === "acquired") return result;
        throw unavailable();
      } finally {
        clearTimeout(cleanupTimer);
      }
    };
    cancelAdmission = cancel;
    for (;;) {
      if (signal?.aborted || Date.now() >= localDeadline) return await cancel();
      const result = await Promise.race([
        fresh()
          .acquire(ticket, epoch, deadline)
          .catch((error: unknown) => {
            admissionFailure ??= error;
            return null;
          }),
        stopped,
      ]);
      if (result === null) return await cancel();
      if (result.status === "acquired") return result;
      if (result.status === "recovery_required") {
        let cause: unknown = new Error("source_preserving_recovery_blocked");
        if (result.failure) {
          try {
            receiveNativeFailure(result.failure);
          } catch (error) {
            cause = error;
          }
        }
        throw new VibeEasyError("workspace.recovery_required", {
          cause,
        });
      }
      if (result.status === "cancelled" && Date.now() >= localDeadline)
        throw unavailable();
      if (result.status === "effects_pending" || result.status === "cancelled")
        throw ownershipLost();
      const delay = new Promise<void>((resolve) => {
        delayTimer = setTimeout(
          resolve,
          Math.min(
            result.retryAfterMs,
            Math.max(0, localDeadline - Date.now()),
          ),
        );
      });
      await Promise.race([delay, stopped]);
      clearTimeout(delayTimer);
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(delayTimer);
    signal?.removeEventListener("abort", stop);
  }
}
