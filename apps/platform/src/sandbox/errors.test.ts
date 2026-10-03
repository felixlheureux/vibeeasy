import { describe, expect, it } from "vitest";
import { classifySandboxFailure } from "./errors.js";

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
    },
  );
});
