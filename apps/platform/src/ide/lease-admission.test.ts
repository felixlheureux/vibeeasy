import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserSessionCoordinator } from "../browser/coordinator-client.js";
import {
  acquireLease,
  cancelLeaseWaiter,
  emptyState,
  releaseLease,
} from "../sandbox/coordinator-lease.js";
import { withProjectLease } from "./coordinator-client.js";

const timing = {
  ...DEFAULT_RUNTIME_CONFIG.coordinator,
  admissionWaitMs: 2_000,
};
function fixture(coordinatorOffsetMs = 0) {
  const now = () => Date.now() + coordinatorOffsetMs;
  let state = acquireLease(
    emptyState(),
    "holder",
    now(),
    () => "holder-token",
  ).state;
  const stub = {
    queueEpoch: vi.fn(async () => ({ epoch: 3, now: now() })),
    acquire: vi.fn(async (ticket: string, _epoch: number, deadline: number) => {
      if (deadline > now() + timing.admissionWaitMs)
        throw new TypeError("Invalid admission deadline");
      const next = acquireLease(
        state,
        ticket,
        now(),
        () => "granted",
        timing,
        deadline,
      );
      state = next.state;
      return next.result;
    }),
    cancelWaiter: vi.fn(
      async (ticket: string, _epoch: number, deadline: number) => {
        const next = cancelLeaseWaiter(state, ticket, now(), deadline);
        state = next.state;
        return next.result;
      },
    ),
    sourceGeneration: vi.fn(async () => 0),
    release: vi.fn(async (token: string) => {
      state = releaseLease(state, token, now()).state;
      return true;
    }),
    heartbeat: vi.fn(async () => true),
  };
  return {
    stub,
    namespace: { idFromName: () => "id", get: () => stub },
    state: () => state,
  };
}

afterEach(() => vi.useRealTimers());
describe("bounded Project admission", () => {
  it.each([-5_000, 5_000])(
    "admits using the coordinator clock offset by %sms without changing the local budget",
    async (offset) => {
      vi.useFakeTimers();
      const f = fixture(offset);
      await f.stub.release("holder-token");
      const localStart = Date.now();
      const coordinatorStart = localStart + offset;
      f.stub.queueEpoch.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        return { epoch: 3, now: coordinatorStart };
      });
      const action = vi.fn(async () => "done");
      const pending = withProjectLease(
        f.namespace as never,
        "project",
        action,
        timing,
      );
      await vi.advanceTimersByTimeAsync(300);
      await expect(pending).resolves.toBe("done");
      expect(f.stub.acquire.mock.calls[0]?.[2]).toBe(
        coordinatorStart + timing.admissionWaitMs - 300,
      );
      expect(action).toHaveBeenCalledOnce();
      expect(f.stub.cancelWaiter).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it.each(["workspace", "browser"])(
    "removes an aborted %s waiter and never executes its action",
    async (kind) => {
      vi.useFakeTimers();
      const f = fixture();
      const controller = new AbortController();
      const action = vi.fn(async () => "done");
      const pending =
        kind === "workspace"
          ? withProjectLease(
              f.namespace as never,
              "project",
              action,
              timing,
              controller.signal,
            )
          : createBrowserSessionCoordinator(
              f.namespace as never,
              timing,
              controller.signal,
            ).withBrowserLease("project", action);
      const rejected = expect(pending).rejects.toMatchObject({
        code: "workspace.unavailable",
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(f.state().waiters).toHaveLength(1);
      controller.abort();
      await rejected;
      expect(f.state().waiters).toHaveLength(0);
      expect(f.stub.cancelWaiter).toHaveBeenCalledExactlyOnceWith(
        f.stub.acquire.mock.calls[0]?.[0],
        3,
        f.stub.acquire.mock.calls[0]?.[2],
      );
      await f.stub.release("holder-token");
      const call = f.stub.acquire.mock.calls[0];
      if (!call) throw new Error("Missing waiter");
      expect((await f.stub.acquire(...call)).status).toBe("cancelled");
      expect(action).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it("does not contact the coordinator for an already aborted caller", async () => {
    const f = fixture();
    await expect(
      withProjectLease(
        f.namespace as never,
        "project",
        vi.fn(),
        timing,
        AbortSignal.abort(),
      ),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(f.stub.queueEpoch).not.toHaveBeenCalled();
  });
  it.each([-5_000, 0, 5_000])(
    "expires once without refreshing its budget at clock offset %sms",
    async (offset) => {
      vi.useFakeTimers();
      const f = fixture(offset);
      const action = vi.fn();
      const pending = withProjectLease(
        f.namespace as never,
        "project",
        action,
        timing,
      );
      const rejected = expect(pending).rejects.toMatchObject({
        code: "workspace.unavailable",
      });
      await vi.advanceTimersByTimeAsync(timing.admissionWaitMs);
      await rejected;
      expect(
        new Set(f.stub.acquire.mock.calls.map((call) => call[2])).size,
      ).toBe(1);
      expect(f.state().waiters).toHaveLength(0);
      expect(action).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it.each(["failed", "stalled"])(
    "does not execute or poll after a %s cancellation RPC",
    async (kind) => {
      vi.useFakeTimers();
      const f = fixture();
      f.stub.cancelWaiter.mockImplementation(async () => {
        if (kind === "failed") throw new Error("lost response");
        return new Promise(() => {});
      });
      const action = vi.fn();
      const controller = new AbortController();
      const pending = withProjectLease(
        f.namespace as never,
        "project",
        action,
        timing,
        controller.signal,
      );
      const rejected = expect(pending).rejects.toMatchObject({
        code: "workspace.unavailable",
      });
      await vi.advanceTimersByTimeAsync(0);
      controller.abort();
      await vi.advanceTimersByTimeAsync(timing.retryAfterMs);
      await rejected;
      await vi.advanceTimersByTimeAsync(timing.admissionWaitMs);
      expect(f.stub.acquire).toHaveBeenCalledOnce();
      expect(f.stub.cancelWaiter).toHaveBeenCalledOnce();
      expect(action).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
  it("lets a transactionally granted operation settle after an abort racing its lost acquisition reply", async () => {
    vi.useFakeTimers();
    const f = fixture();
    await f.stub.release("holder-token");
    const acquire = f.stub.acquire.getMockImplementation();
    const controller = new AbortController();
    f.stub.acquire.mockImplementation(async (...args) => {
      await acquire?.(...args);
      controller.abort();
      return new Promise(() => {});
    });
    const action = vi.fn(async (lease) => {
      expect(lease.signal.aborted).toBe(false);
      return "settled";
    });
    await expect(
      withProjectLease(
        f.namespace as never,
        "project",
        action,
        timing,
        controller.signal,
      ),
    ).resolves.toBe("settled");
    expect(action).toHaveBeenCalledOnce();
    expect(f.stub.release).toHaveBeenLastCalledWith("granted", 2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("retains exactly one bounded cleanup promise on queued abort", async () => {
  vi.useFakeTimers();
  const f = fixture();
  const controller = new AbortController();
  const retained: Promise<void>[] = [];
  const pending = withProjectLease(
    f.namespace as never,
    "project",
    vi.fn(),
    timing,
    controller.signal,
    (cleanup) => retained.push(cleanup),
  );
  const rejected = expect(pending).rejects.toMatchObject({
    code: "workspace.unavailable",
  });
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  expect(retained).toHaveLength(1);
  await retained[0];
  await rejected;
  expect(f.stub.cancelWaiter).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels before a delayed acquire can grant and never runs its action", async () => {
  vi.useFakeTimers();
  const f = fixture();
  await f.stub.release("holder-token");
  const acquire = f.stub.acquire.getMockImplementation();
  let resume!: () => void;
  const barrier = new Promise<void>((resolve) => {
    resume = resolve;
  });
  f.stub.acquire.mockImplementation(async (...args) => {
    await barrier;
    const result = await acquire?.(...args);
    if (!result) throw new Error("Missing transition");
    expect(result.status).toBe("cancelled");
    return result;
  });
  const controller = new AbortController();
  const action = vi.fn();
  const pending = withProjectLease(
    f.namespace as never,
    "project",
    action,
    timing,
    controller.signal,
  );
  const rejected = expect(pending).rejects.toMatchObject({
    code: "workspace.unavailable",
  });
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  await rejected;
  resume();
  await vi.advanceTimersByTimeAsync(0);
  expect(action).not.toHaveBeenCalled();
  expect(f.state().active).toBeNull();
});

it("does not propagate caller abort after admission into the operation context", async () => {
  const f = fixture();
  await f.stub.release("holder-token");
  const controller = new AbortController();
  await expect(
    withProjectLease(
      f.namespace as never,
      "project",
      async (lease) => {
        controller.abort();
        expect(lease.signal.aborted).toBe(false);
        await lease.current();
        return "completed";
      },
      timing,
      controller.signal,
    ),
  ).resolves.toBe("completed");
  expect(f.stub.cancelWaiter).not.toHaveBeenCalled();
  expect(f.stub.release).toHaveBeenLastCalledWith("granted", 2);
});

it("bounds epoch lookup without creating a waiter after a late reply", async () => {
  vi.useFakeTimers();
  const f = fixture();
  let finish!: (window: { epoch: number; now: number }) => void;
  f.stub.queueEpoch.mockImplementation(
    () =>
      new Promise<{ epoch: number; now: number }>((resolve) => {
        finish = resolve;
      }),
  );
  const action = vi.fn();
  const pending = withProjectLease(
    f.namespace as never,
    "project",
    action,
    timing,
  );
  const rejected = expect(pending).rejects.toMatchObject({
    code: "workspace.unavailable",
  });
  await vi.advanceTimersByTimeAsync(timing.admissionWaitMs);
  await rejected;
  finish({ epoch: 3, now: Date.now() });
  await vi.advanceTimersByTimeAsync(0);
  expect(f.stub.acquire).not.toHaveBeenCalled();
  expect(f.stub.cancelWaiter).not.toHaveBeenCalled();
  expect(action).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
