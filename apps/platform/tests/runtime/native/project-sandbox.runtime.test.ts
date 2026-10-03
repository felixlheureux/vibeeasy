import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { Files } from "@cloudflare/sandbox";
import { describe, expect, it } from "vitest";

describe("native ProjectSandbox with real local Container", () => {
  it("lets idle compute stop without an unconditional monitor or keepalive", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    try {
      await stub.ensureCompute();
      // Native inactivity starts when the DO becomes inactive, not when its
      // last RPC returns. Evict between observations instead of keeping it live.
      await expect
        .poll(
          async () => {
            const observation = await stub.inspectCompute();
            if (observation.status !== "cold") await evictDurableObject(stub);
            return observation;
          },
          { timeout: 10_000, interval: 3_000 },
        )
        .toEqual({ status: "cold" });
    } finally {
      await stub.destroyCompute(reason);
    }
  });
  it("starts, reinitializes around live compute, and destroys only with attribution", async () => {
    const id = crypto.randomUUID();
    const stub = env.PROJECT_SANDBOX.getByName(id);
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    try {
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      expect(
        await Promise.all([stub.ensureCompute(), stub.ensureCompute()]),
      ).toEqual([{ status: "available" }, { status: "available" }]);
      await runInDurableObject(stub, async (_instance, state) => {
        if (!state.container) throw new Error("native container missing");
        const process = await state.container.exec(
          [
            "/bin/sh",
            "-c",
            "printf retained > /workspace/project/native-proof",
          ],
          { cwd: "/workspace", stdout: "ignore", stderr: "ignore" },
        );
        expect(await process.exitCode).toBe(0);
        const files = new Files(state.container);
        const result = await files.readFile("/workspace/project/native-proof");
        expect(await result.text()).toBe("retained");
      });
      await stub.holdWork(reason.correlationId, Date.now() + 90_000);
      await evictDurableObject(stub);
      const fresh = env.PROJECT_SANDBOX.getByName(id);
      expect(await fresh.inspectCompute()).toEqual({ status: "starting" });
      expect(await fresh.ensureCompute()).toEqual({ status: "available" });
      await runInDurableObject(fresh, async (_instance, state) => {
        if (!state.container) throw new Error("native container missing");
        const process = await state.container.exec(
          [
            "/bin/sh",
            "-c",
            "test $(cat /workspace/project/native-proof) = retained",
          ],
          { cwd: "/workspace", stdout: "ignore", stderr: "ignore" },
        );
        expect(await process.exitCode).toBe(0);
        expect(await state.storage.getAlarm()).not.toBeNull();
      });
      expect(await fresh.releaseWork(reason.correlationId)).toBe(true);
    } finally {
      await env.PROJECT_SANDBOX.getByName(id).destroyCompute(reason);
    }
    expect(await env.PROJECT_SANDBOX.getByName(id).inspectCompute()).toEqual({
      status: "cold",
    });
  });
});
