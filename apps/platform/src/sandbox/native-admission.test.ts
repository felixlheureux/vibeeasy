import { expect, it, vi } from "vitest";
import { nativeAdmissions, settleNativeWork } from "./native-admission.js";
import { withNativeDeadline } from "./native-process.js";

it("keeps a timed-out native continuation admitted until it actually settles", async () => {
  vi.useFakeTimers();
  let finish: () => void = () => {};
  const barrier = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const admission = {
    token: crypto.randomUUID(),
    pending: new Set<Promise<unknown>>(),
  };
  try {
    const call = nativeAdmissions.run(admission, () =>
      withNativeDeadline(Date.now() + 100, async () => {
        await barrier;
      }),
    );
    const rejected = expect(call).rejects.toThrow("Native outcome unknown");
    await vi.advanceTimersByTimeAsync(100);
    await rejected;
    expect(admission.pending.size).toBe(1);
    let settled = false;
    const drain = settleNativeWork(admission).then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    finish();
    await drain;
    expect(settled).toBe(true);
    expect(admission.pending.size).toBe(0);
  } finally {
    finish();
    vi.useRealTimers();
  }
});
