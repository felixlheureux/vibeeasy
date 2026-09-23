import {
  ContainerUnavailableError,
  OperationInterruptedError,
  RPCTransportError,
} from "@cloudflare/sandbox/errors";
import { describe, expect, it, vi } from "vitest";
import { classifySandboxFailure, retryPreparation } from "./errors.js";

function typedError<T extends Error>(prototype: object, fields: object): T {
  return Object.assign(Object.create(prototype), fields) as T;
}

describe("Sandbox error classification", () => {
  it("retries only work the SDK says never started", async () => {
    const unavailable = typedError<ContainerUnavailableError>(
      ContainerUnavailableError.prototype,
      { context: { reason: "container_starting", retryable: true, retryAfterMs: 7 } },
    );
    expect(classifySandboxFailure(unavailable)).toEqual({
      kind: "not_started",
      retryAfterMs: 7,
    });
    const action = vi.fn()
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValue("ready");
    const wait = vi.fn(async () => {});
    await expect(retryPreparation(action, { wait })).resolves.toBe("ready");
    expect(wait).toHaveBeenCalledWith(7);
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
});
