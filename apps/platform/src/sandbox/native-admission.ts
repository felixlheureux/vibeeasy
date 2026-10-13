import { AsyncLocalStorage } from "node:async_hooks";

export type NativeAdmission = {
  token: string;
  pending: Set<Promise<unknown>>;
  /** Invocation-local restriction, installed only by active workspace startup. */
  active?: { generation: string; assertRunning: () => void };
};
export const nativeAdmissions = new AsyncLocalStorage<NativeAdmission>();

/** A local deadline cancels waiting, not an admitted asynchronous continuation. */
export function trackNativeWork<T>(work: Promise<T>): Promise<T> {
  const admission = nativeAdmissions.getStore();
  if (!admission) return work;
  admission.pending.add(work);
  void work.finally(() => admission.pending.delete(work)).catch(() => {});
  return work;
}

export async function settleNativeWork(
  admission: NativeAdmission,
): Promise<void> {
  // A continuation can admit more child work while its parent is settling.
  while (admission.pending.size)
    await Promise.allSettled([...admission.pending]);
}
