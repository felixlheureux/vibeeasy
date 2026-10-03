import { describe, expect, it, vi } from "vitest";
import {
  classifySandboxFailure,
  containerUnavailableReason,
  retryPreparation,
} from "./errors.js";

describe("native Sandbox error classification", () => {
  it.each([
    new Error("native RPC lost"),
    "disconnected",
    {
      name: "ContainerUnavailableError",
      context: { reason: "container_starting", retryAfterMs: 7 },
    },
  ])(
    "never treats generic or old named errors as proof of non-execution: %j",
    async (error) => {
      expect(classifySandboxFailure(error)).toEqual({
        kind: "outcome_unknown",
      });
      const action = vi.fn(async () => {
        throw error;
      });
      const wait = vi.fn();
      await expect(retryPreparation(action, { wait })).rejects.toBe(error);
      expect(action).toHaveBeenCalledOnce();
      expect(wait).not.toHaveBeenCalled();
      expect(containerUnavailableReason(error)).toBeUndefined();
    },
  );
});
