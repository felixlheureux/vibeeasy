import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../errors.js";
import { withProjectLease } from "./coordinator-client.js";

function fixture() {
  const stub = {
    acquire: vi.fn(async () => ({ status: "acquired", token: "token" })),
    sourceGeneration: vi.fn(async () => 1),
    release: vi.fn(async () => true),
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
  it.each(["completed", "known_error"])("releases after %s", async (kind) => {
    const { stub, namespace } = fixture();
    await withProjectLease(namespace as never, "project", async () => {
      if (kind === "known_error")
        throw new VibeEasyError("request.validation_failed");
      return { execution_outcome: "completed" };
    }).catch(() => {});
    expect(stub.release).toHaveBeenCalledExactlyOnceWith("token");
  });
});
