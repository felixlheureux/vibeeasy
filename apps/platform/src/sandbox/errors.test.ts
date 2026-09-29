import {
  ContainerUnavailableError,
  OperationInterruptedError,
  RPCTransportError,
} from "@cloudflare/sandbox/errors";
import { describe, expect, it, vi } from "vitest";
import { OperationDeadline } from "./deadlines.js";
import {
  classifySandboxFailure,
  containerUnavailableReason,
  retryPreparation,
} from "./errors.js";

function typedError<T extends Error>(
  prototype: object,
  fields: Record<string, unknown>,
): T {
  const instance = Object.create(prototype) as T;
  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(instance, key, {
      value,
      configurable: true,
      writable: true,
    });
  }
  return instance;
}

describe("Sandbox error classification", () => {
  it("retries only work the SDK says never started", async () => {
    const unavailable = typedError<ContainerUnavailableError>(
      ContainerUnavailableError.prototype,
      {
        context: {
          reason: "container_starting",
          retryable: true,
          retryAfterMs: 7,
        },
      },
    );
    expect(classifySandboxFailure(unavailable)).toEqual({
      kind: "not_started",
      retryAfterMs: 7,
    });
    const action = vi
      .fn()
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValue("ready");
    const wait = vi.fn(async () => {});
    await expect(retryPreparation(action, { wait })).resolves.toBe("ready");
    expect(wait).toHaveBeenCalledWith(7);
    expect(containerUnavailableReason(unavailable)).toBe("container_starting");
    expect(
      containerUnavailableReason({ context: { reason: "customer secret" } }),
    ).toBeUndefined();
  });

  it.each([
    typedError<OperationInterruptedError>(OperationInterruptedError.prototype, {
      context: { admitted: "unknown" },
    }),
    typedError<RPCTransportError>(RPCTransportError.prototype, {
      context: { kind: "peer_closed" },
    }),
  ])("requires inspection for uncertain mutation outcomes", (error) => {
    expect(classifySandboxFailure(error)).toEqual({ kind: "outcome_unknown" });
  });

  it("honors the provider delay while the shared deadline permits a retry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10_000);
      const deadline = new OperationDeadline(5_000);
      const unavailable = typedError<ContainerUnavailableError>(
        ContainerUnavailableError.prototype,
        { context: { retryAfterMs: 700 } },
      );
      const action = vi
        .fn()
        .mockRejectedValueOnce(unavailable)
        .mockResolvedValue("ready");
      const wait = vi.fn(async (ms: number) => {
        vi.setSystemTime(Date.now() + ms);
      });
      await expect(
        retryPreparation(action, {
          wait,
          hasTimeFor: (ms) => deadline.hasTimeFor(ms),
          minHeadroomMs: 1_000,
        }),
      ).resolves.toBe("ready");
      expect(wait).toHaveBeenCalledExactlyOnceWith(700);
      expect(action).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not wait or make another attempt without deadline headroom", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10_000);
      const deadline = new OperationDeadline(1_500);
      const unavailable = typedError<ContainerUnavailableError>(
        ContainerUnavailableError.prototype,
        { context: { retryAfterMs: 700 } },
      );
      const action = vi.fn(async () => {
        throw unavailable;
      });
      const wait = vi.fn(async () => {});
      await expect(
        retryPreparation(action, {
          wait,
          hasTimeFor: (ms) => deadline.hasTimeFor(ms),
          minHeadroomMs: 1_000,
        }),
      ).rejects.toBe(unavailable);
      expect(action).toHaveBeenCalledOnce();
      expect(wait).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
