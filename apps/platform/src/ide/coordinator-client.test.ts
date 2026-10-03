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
    acquire: vi.fn(async () => ({ status: "acquired", token: "token" })),
    sourceGeneration: vi.fn(async () => 1),
    release: vi.fn(async (_token: string) => true),
    heartbeat: vi.fn(async () => true),
  };
  return {
    stub,
    namespace: { idFromName: vi.fn(() => "id"), get: vi.fn(() => stub) },
  };
}
describe("Project lease completion fencing", () => {
  it.each(["reply", "throw", "transport"])(
    "retains ownership for uncertain %s",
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
      expect(stub.release).not.toHaveBeenCalled();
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

  it("retains unclassified infrastructure failures regardless of public retry advice", async () => {
    const { stub, namespace } = fixture();
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("admitted write response lost"),
    });
    await expect(
      withProjectLease(namespace as never, "project", async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(stub.release).not.toHaveBeenCalled();
  });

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
        async (lease) => {
          await held;
          lease.rejectSettled(error);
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
      withProjectLease(namespace as never, "project", async (lease) => {
        state = releaseLease(state, "token", 1).state;
        state = acquireLease(
          state,
          "replacement",
          2,
          () => "replacement-token",
        ).state;
        lease.rejectSettled(error);
      }),
    ).rejects.toBe(error);
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
    expect(state.active?.token).toBe("replacement-token");
  });
});
