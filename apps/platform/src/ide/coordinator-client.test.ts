import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import {
  acquireLease,
  emptyState,
  releaseLease,
} from "../sandbox/coordinator-lease.js";
import { withProjectLease } from "./coordinator-client.js";

function fixture() {
  const stub = {
    queueEpoch: vi.fn(async () => ({ epoch: 0, now: Date.now() })),
    acquire: vi.fn(async (_ticket: string, _queueEpoch: number) => ({
      status: "acquired",
      token: "token",
    })),
    sourceGeneration: vi.fn(async () => 1),
    release: vi.fn(async (_token: string) => true),
    heartbeat: vi.fn(async () => true),
    revoke: vi.fn(async () => true),
    admitEffect: vi.fn(
      async (_token: string, _id: string, _kind: string) => true,
    ),
    settleEffect: vi.fn(
      async (_token: string, _id: string, _recycle: boolean) => true,
    ),
  };
  return {
    stub,
    namespace: { idFromName: vi.fn(() => "id"), get: vi.fn(() => stub) },
  };
}
describe("Project lease completion fencing", () => {
  it("stops a queued caller after an operator changes its queue epoch", async () => {
    const { stub, namespace } = fixture();
    stub.queueEpoch.mockResolvedValue({ epoch: 7, now: Date.now() });
    stub.acquire
      .mockResolvedValueOnce({ status: "waiting", retryAfterMs: 0 } as never)
      .mockResolvedValueOnce({ status: "cancelled" } as never);
    const action = vi.fn();
    await expect(
      withProjectLease(namespace as never, "project", action),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(action).not.toHaveBeenCalled();
    expect(stub.acquire.mock.calls.every((call) => call[1] === 7)).toBe(true);
    expect(stub.release).not.toHaveBeenCalled();
  });
  it.each(["reply", "throw", "transport"])(
    "asks the coordinator to release after uncertain %s",
    async (kind) => {
      const { stub, namespace } = fixture();
      const action = async () => {
        if (kind === "throw")
          throw new VibeEasyError("execution.outcome_unknown", {
            cause: new Error("lost"),
          });
        if (kind === "transport") throw new Error("RPC lost");
        return { execution_outcome: "unknown" };
      };
      await withProjectLease(namespace as never, "project", action).catch(
        () => {},
      );
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
    },
  );
  it.each(["completed", "known_error", "historically_unknown", "nonzero"])(
    "releases after %s",
    async (kind) => {
      const { stub, namespace } = fixture();
      await withProjectLease(namespace as never, "project", async (lease) => {
        if (kind === "known_error")
          lease.rejectSettled(new VibeEasyError("request.validation_failed"));
        if (kind === "historically_unknown")
          // Trusted owner has separately established termination; public advice
          // must still describe the historically unknown outcome.
          lease.rejectSettled(
            new VibeEasyError("execution.outcome_unknown", {
              cause: new Error("terminated but response lost"),
            }),
          );
        return {
          execution_outcome: "completed",
          exit_code: kind === "nonzero" ? 1 : 0,
        };
      }).catch(() => {});
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
    },
  );

  it("releases an application failure before any effect regardless of public retry advice", async () => {
    const { stub, namespace } = fixture();
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("database query failed before any effect"),
    });
    await expect(
      withProjectLease(namespace as never, "project", async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
  });

  it("releases after a settled effect followed by an ordinary exception", async () => {
    const { stub, namespace } = fixture();
    const error = new Error(
      "application query failed after provider completion",
    );
    await expect(
      withProjectLease(namespace as never, "project", async (lease) => {
        await lease.effect("durable", async () => "committed");
        throw error;
      }),
    ).rejects.toBe(error);
    expect(stub.settleEffect).toHaveBeenCalledOnce();
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
  });

  it.each(["refused", "lost"])(
    "preserves an unknown result when final release is %s without retry",
    async (failure) => {
      const { stub, namespace } = fixture();
      if (failure === "refused") stub.release.mockResolvedValue(false);
      else stub.release.mockRejectedValue(new Error("release response lost"));
      const result = { execution_outcome: "unknown" };
      await expect(
        withProjectLease(namespace as never, "project", async () => result),
      ).resolves.toBe(result);
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
      expect(stub.acquire).toHaveBeenCalledOnce();
    },
  );

  it("preserves the primary error when an in-flight heartbeat and release fail", async () => {
    vi.useFakeTimers();
    try {
      const { stub, namespace } = fixture();
      let rejectHeartbeat!: (error: Error) => void;
      stub.heartbeat.mockImplementation(
        () =>
          new Promise<boolean>((_resolve, reject) => {
            rejectHeartbeat = reject;
          }),
      );
      stub.release.mockRejectedValue(new Error("release lost"));
      let finish!: () => void;
      const held = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const error = new VibeEasyError("edit.context_not_found");
      const pending = withProjectLease(
        namespace as never,
        "project",
        async () => {
          await held;
          throw error;
        },
      );
      const assertion = expect(pending).rejects.toBe(error);
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
      );
      finish();
      await assertion;
      rejectHeartbeat(new Error("heartbeat lost"));
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs * 2,
      );
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
      expect(stub.heartbeat).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("cannot release a replacement owner during stale action cleanup", async () => {
    const { stub, namespace } = fixture();
    let state = acquireLease(emptyState(), "first", 0, () => "token").state;
    stub.release.mockImplementation(async (token) => {
      const transition = releaseLease(state, token, 3);
      state = transition.state;
      return transition.released;
    });
    const error = new VibeEasyError("edit.context_ambiguous");
    await expect(
      withProjectLease(namespace as never, "project", async () => {
        state = releaseLease(state, "token", 1).state;
        state = acquireLease(
          state,
          "replacement",
          2,
          () => "replacement-token",
        ).state;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
    expect(state.active?.token).toBe("replacement-token");
  });
});

describe("revoked Project continuations", () => {
  it.each(["false", "transport"])(
    "stops further effects after heartbeat %s",
    async (failure) => {
      vi.useFakeTimers();
      try {
        const { stub, namespace } = fixture();
        if (failure === "false") stub.heartbeat.mockResolvedValue(false);
        else
          stub.heartbeat.mockRejectedValue(new Error("heartbeat disconnected"));
        let resume!: () => void;
        let signal!: AbortSignal;
        const barrier = new Promise<void>((resolve) => {
          resume = resolve;
        });
        const write = vi.fn(async () => {});
        const pending = withProjectLease(
          namespace as never,
          "project",
          async (lease) => {
            signal = lease.signal;
            await lease.current();
            await barrier;
            await lease.effect("durable", write);
          },
        );
        const rejected = expect(pending).rejects.toMatchObject({
          code: "workspace.outcome_unknown",
        });
        await vi.advanceTimersByTimeAsync(
          DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
        );
        expect(signal.aborted).toBe(true);
        expect(stub.revoke).toHaveBeenCalledExactlyOnceWith("token");
        resume();
        await rejected;
        expect(write).not.toHaveBeenCalled();
        expect(stub.admitEffect).not.toHaveBeenCalled();
        expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("keeps an admitted callback pinned until settlement after cancellation", async () => {
    vi.useFakeTimers();
    try {
      const { stub, namespace } = fixture();
      stub.heartbeat.mockResolvedValue(false);
      let finish!: () => void;
      const barrier = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const pending = withProjectLease(
        namespace as never,
        "project",
        async (lease) =>
          lease.effect("durable", async () => {
            await barrier;
            return "committed";
          }),
      );
      const rejected = expect(pending).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
      );
      expect(stub.admitEffect).toHaveBeenCalledOnce();
      expect(stub.settleEffect).not.toHaveBeenCalled();
      expect(stub.release).not.toHaveBeenCalled();
      finish();
      await rejected;
      expect(stub.settleEffect).toHaveBeenCalledExactlyOnceWith(
        "token",
        stub.admitEffect.mock.calls[0]?.[1],
        false,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("recognizes a committed lost response without replay while its admission still excludes B", async () => {
    const { stub, namespace } = fixture();
    const lost = new Error("commit response lost");
    const commit = vi.fn(async () => {
      throw lost;
    });
    const inspect = vi.fn(async () => {
      expect(stub.settleEffect).not.toHaveBeenCalled();
      return { value: "confirmed" };
    });
    await expect(
      withProjectLease(namespace as never, "project", (lease) =>
        lease.effect("durable", commit, inspect),
      ),
    ).resolves.toBe("confirmed");
    expect(commit).toHaveBeenCalledOnce();
    expect(inspect).toHaveBeenCalledOnce();
    expect(stub.settleEffect).toHaveBeenCalledOnce();
  });

  it("retains unresolved durable admission and preserves the initiating error", async () => {
    const { stub, namespace } = fixture();
    const lost = new Error("commit response lost");
    await expect(
      withProjectLease(namespace as never, "project", (lease) =>
        lease.effect(
          "durable",
          async () => {
            throw lost;
          },
          async () => null,
        ),
      ),
    ).rejects.toBe(lost);
    expect(stub.settleEffect).not.toHaveBeenCalled();
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
  });

  it("rejects an obsolete completed response and preserves an explicitly unknown command", async () => {
    const { stub, namespace } = fixture();
    stub.sourceGeneration.mockResolvedValue(null as never);
    await expect(
      withProjectLease(namespace as never, "project", async () => "ready"),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    await expect(
      withProjectLease(namespace as never, "project", async () => ({
        execution_outcome: "unknown",
      })),
    ).resolves.toEqual({ execution_outcome: "unknown" });
  });
});
