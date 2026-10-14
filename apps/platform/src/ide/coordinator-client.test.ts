import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { normalizeError, VibeEasyError } from "../errors.js";
import { Telemetry } from "../observability.js";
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
      epoch: 1,
    })),
    sourceGeneration: vi.fn(async () => 1),
    completion: vi.fn(async (_token: string, _epoch: number) => false),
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
  it.each(["request_lost", "refused", "observation_lost"])(
    "rejects ordinary success after unconfirmed release: %s",
    async (failure) => {
      const { stub, namespace } = fixture();
      if (failure === "refused") stub.release.mockResolvedValue(false);
      else stub.release.mockRejectedValue(new Error("release lost"));
      if (failure === "observation_lost")
        stub.completion.mockRejectedValue(new Error("inspection lost"));
      const action = vi.fn(async () => "edited");
      await expect(
        withProjectLease(namespace as never, "project", action),
      ).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
        definition: { retry: "inspect_first" },
      });
      expect(action).toHaveBeenCalledOnce();
      expect(stub.acquire).toHaveBeenCalledOnce();
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
      expect(stub.completion).toHaveBeenCalledExactlyOnceWith("token", 1);
    },
  );

  it("reconciles committed release with a lost acknowledgement without replay", async () => {
    const { stub, namespace } = fixture();
    stub.release.mockRejectedValue(new Error("reply lost after commit"));
    stub.completion.mockResolvedValue(true);
    const action = vi.fn(async () => "edited");
    await expect(
      withProjectLease(namespace as never, "project", action),
    ).resolves.toBe("edited");
    expect(action).toHaveBeenCalledOnce();
    expect(stub.acquire).toHaveBeenCalledOnce();
  });

  it("keeps normal completion cheap", async () => {
    const { stub, namespace } = fixture();
    await expect(
      withProjectLease(namespace as never, "project", async () => "edited"),
    ).resolves.toBe("edited");
    expect(stub.completion).not.toHaveBeenCalled();
  });

  it.each(["refused", "lost"])(
    "preserves a primary error with %s cleanup evidence",
    async (failure) => {
      const { stub, namespace } = fixture();
      if (failure === "refused") stub.release.mockResolvedValue(false);
      else stub.release.mockRejectedValue(new Error("lost"));
      const error = new VibeEasyError("edit.context_not_found");
      await expect(
        withProjectLease(namespace as never, "project", async () => {
          throw error;
        }),
      ).rejects.toSatisfy((actual: unknown) =>
        failure === "refused"
          ? actual === error
          : actual instanceof AggregateError && actual.cause === error,
      );
      expect(error.diagnostic).toMatchObject({
        reconciliation_status: "lease_completion_unknown",
      });
    },
  );

  it.each([false, true])(
    "reports known saved truth with unconfirmed completion (stale generation %s)",
    async (stale) => {
      const { stub, namespace } = fixture();
      stub.release.mockResolvedValue(false);
      if (stale) stub.sourceGeneration.mockResolvedValue(null as never);
      await expect(
        withProjectLease(namespace as never, "project", async (lease) => {
          lease.recordFinalizedCheckpoint?.();
          return { commit_sha: "saved" };
        }),
      ).rejects.toMatchObject({
        code: "workspace.checkpoint_completion_unknown",
        definition: { retry: "inspect_first" },
      });
    },
  );

  it("cannot infer a save from guest returned fields", async () => {
    const { stub, namespace } = fixture();
    stub.release.mockResolvedValue(false);
    await expect(
      withProjectLease(namespace as never, "project", async () => ({
        commit_sha: "forged",
        finalized: true,
      })),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
  });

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
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
      const assertion = expect(pending).rejects.toMatchObject({ cause: error });
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
      );
      finish();
      rejectHeartbeat(new Error("heartbeat lost"));
      await assertion;
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs * 2,
      );
      expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
      expect(stub.heartbeat).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["resolved", "rejected"])(
    "ignores a late heartbeat %s after clean completion",
    async (reply) => {
      vi.useFakeTimers();
      try {
        const { stub, namespace } = fixture();
        let resolveHeartbeat!: (value: boolean) => void;
        let rejectHeartbeat!: (error: Error) => void;
        stub.heartbeat.mockImplementation(
          () =>
            new Promise<boolean>((resolve, reject) => {
              resolveHeartbeat = resolve;
              rejectHeartbeat = reject;
            }),
        );
        let finish!: () => void;
        const held = new Promise<void>((resolve) => {
          finish = resolve;
        });
        const pending = withProjectLease(
          namespace as never,
          "project",
          async () => {
            await held;
            return "edited";
          },
        );
        await vi.advanceTimersByTimeAsync(
          DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
        );
        finish();
        await vi.advanceTimersByTimeAsync(0);
        if (reply === "resolved") resolveHeartbeat(false);
        else rejectHeartbeat(new Error("late heartbeat loss"));
        await expect(pending).resolves.toBe("edited");
        await vi.advanceTimersByTimeAsync(0);
        expect(stub.revoke).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    },
  );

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
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
        expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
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

function emittedLeaseFailure(error: unknown) {
  const records: Record<string, unknown>[] = [];
  const sink = (record: Record<string, unknown>) => {
    records.push(record);
  };
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: "local",
      release: "local",
      trace_id: "lease-test",
    },
    {},
    { log: sink, warn: sink, error: sink },
  );
  const id = telemetry.capture(error);
  expect(telemetry.capture(error)).toBe(id);
  expect(records).toHaveLength(1);
  return JSON.stringify(records[0]);
}

it.each(["rejected", "transport"])(
  "451-A retains heartbeat %s and failed revoke without another admission",
  async (kind) => {
    vi.useFakeTimers();
    try {
      const { stub, namespace } = fixture();
      if (kind === "rejected") stub.heartbeat.mockResolvedValue(false);
      else
        stub.heartbeat.mockRejectedValue(
          new Error("heartbeat socket EPIPE token=secret-canary"),
        );
      stub.revoke.mockRejectedValue(new Error("revocation storage EIO"));
      stub.release.mockResolvedValue(false);
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });
      const action = vi.fn(async () => "should not run");
      let observed: unknown;
      const pending = withProjectLease(
        namespace as never,
        "project",
        async (lease) => {
          await gate;
          return lease.effect("durable", action);
        },
      ).catch((error) => {
        observed = error;
      });
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
      );
      resume();
      await pending;
      expect(normalizeError(observed).definition.retry).toBe("inspect_first");
      const record = emittedLeaseFailure(observed);
      expect(record).toContain(
        kind === "rejected"
          ? "project_heartbeat_ownership_rejected"
          : "heartbeat socket EPIPE",
      );
      expect(record).toContain("revocation storage EIO");
      expect(record).toContain("lease_revoke");
      expect(record).not.toContain("secret-canary");
      expect(action).not.toHaveBeenCalled();
      expect(stub.acquire).toHaveBeenCalledOnce();
      expect(stub.admitEffect).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  },
);

it("451-B retains action and read-only inspection failures without settling or replaying", async () => {
  const { stub, namespace } = fixture();
  const action = vi.fn(async () => {
    throw new Error("backup write response lost");
  });
  const inspect = vi.fn(async () => {
    throw new Error("backup receipt read EIO token=receipt-canary");
  });
  const error = await withProjectLease(namespace as never, "project", (lease) =>
    lease.effect("durable", action, inspect),
  ).catch((error) => error);
  const record = emittedLeaseFailure(error);
  expect(record).toContain("backup write response lost");
  expect(record).toContain("backup receipt read EIO");
  expect(record).toContain("lease_effect_inspection");
  expect(record).not.toContain("receipt-canary");
  expect(action).toHaveBeenCalledOnce();
  expect(inspect).toHaveBeenCalledOnce();
  expect(stub.settleEffect).not.toHaveBeenCalled();
});

it("451-C preserves ownership rejection when required effect settlement also rejects", async () => {
  vi.useFakeTimers();
  try {
    const { stub, namespace } = fixture();
    stub.heartbeat.mockRejectedValue(
      new Error("ownership heartbeat disconnected"),
    );
    stub.admitEffect.mockImplementation(async () => {
      await vi.advanceTimersByTimeAsync(
        DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs,
      );
      return true;
    });
    stub.settleEffect.mockRejectedValue(
      new Error("settlement storage unavailable"),
    );
    const action = vi.fn(async () => "not admitted");
    const error = await withProjectLease(
      namespace as never,
      "project",
      (lease) => lease.effect("durable", action),
    ).catch((error) => error);
    const record = emittedLeaseFailure(error);
    expect(record).toContain("ownership heartbeat disconnected");
    expect(record).toContain("settlement storage unavailable");
    expect(record).toContain("lease_effect_settlement");
    expect(normalizeError(error).code).toBe("workspace.outcome_unknown");
    expect(action).not.toHaveBeenCalled();
    expect(stub.settleEffect).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("451-E preserves finalized checkpoint truth and both completion failures", async () => {
  const { stub, namespace } = fixture();
  stub.release.mockRejectedValue(new Error("release socket reset"));
  stub.completion.mockRejectedValue(new Error("completion storage offline"));
  const error = await withProjectLease(
    namespace as never,
    "project",
    async (lease) => {
      lease.recordFinalizedCheckpoint?.();
      return "saved";
    },
  ).catch((error) => error);
  expect(normalizeError(error).code).toBe(
    "workspace.checkpoint_completion_unknown",
  );
  const record = emittedLeaseFailure(error);
  expect(record).toContain("release socket reset");
  expect(record).toContain("completion storage offline");
  expect(record).toContain("lease_release");
  expect(record).toContain("lease_completion_inspection");
  expect(stub.release).toHaveBeenCalledOnce();
  expect(stub.completion).toHaveBeenCalledOnce();
});

it("451-D retains observation evidence while exact completion stays successful", async () => {
  const { stub, namespace } = fixture();
  stub.release.mockRejectedValue(
    new Error("exact release reply lost token=completion-canary"),
  );
  stub.completion.mockResolvedValue(true);
  const records: Record<string, unknown>[] = [];
  const log = vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  try {
    await expect(
      withProjectLease(namespace as never, "project", async () => "saved"),
    ).resolves.toBe("saved");
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ phase: "lease_completion_reconciled" });
    expect(JSON.stringify(records[0])).toContain("exact release reply lost");
    expect(JSON.stringify(records[0])).not.toContain("completion-canary");
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token", 1);
    expect(stub.completion).toHaveBeenCalledExactlyOnceWith("token", 1);
  } finally {
    log.mockRestore();
  }
});
