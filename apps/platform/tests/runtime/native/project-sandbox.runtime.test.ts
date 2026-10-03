import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { Files } from "@cloudflare/sandbox";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

describe("native ProjectSandbox with real local Container", () => {
  it("cannot complete public HTTPS with native internet disabled", async () => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    try {
      const reply = await stub.runCommand({
        argv: [
          "curl",
          "--silent",
          "--show-error",
          "--fail",
          "--max-time",
          "2",
          "--resolve",
          "registry.npmjs.org:443:104.16.27.34",
          "--output",
          "/dev/null",
          "--write-out",
          "%{http_code}",
          "https://registry.npmjs.org/vite/latest",
        ],
        cwd: "/workspace/project",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10000,
        maxOutputBytes: 1024,
      });
      expect(reply).toMatchObject({
        kind: "result",
        execution_outcome: "completed",
        timed_out: false,
        truncated: false,
        stdout: "000",
      });
      if (reply.kind !== "result") throw new Error("Native probe not started");
      expect(reply.exit_code).not.toBe(0);
    } finally {
      await stub.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  });

  it("lets idle compute stop without an unconditional monitor or keepalive", async () => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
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
            if (observation.status !== "cold")
              await evictDurableObject(rawNativeSandbox(stub));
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
    const stub = await leasedNativeSandbox(id);
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    try {
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
      expect(
        await Promise.all([stub.ensureCompute(), stub.ensureCompute()]),
      ).toEqual([{ status: "available" }, { status: "available" }]);
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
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
          const result = await files.readFile(
            "/workspace/project/native-proof",
          );
          expect(await result.text()).toBe("retained");
        },
      );
      await stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
      await evictDurableObject(rawNativeSandbox(stub));
      const fresh = currentNativeSandbox(id);
      expect(await fresh.inspectCompute()).toEqual({ status: "starting" });
      expect(await fresh.ensureCompute()).toEqual({ status: "available" });
      await runInDurableObject(
        rawNativeSandbox(fresh),
        async (_instance, state) => {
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
        },
      );
      expect(await fresh.releaseWork(nativeLeaseToken(id))).toBe(true);
    } finally {
      await env.PROJECT_SANDBOX.getByName(id).destroyCompute(reason);
    }
    expect(await env.PROJECT_SANDBOX.getByName(id).inspectCompute()).toEqual({
      status: "cold",
    });
  });
});

describe("native Project lease recycle fence", () => {
  it("settles physical shutdown before granting a concurrent replacement lease", async () => {
    const id = newUuidV7();
    const compute = env.PROJECT_SANDBOX.getByName(id);
    const coordinator = env.PROJECT_COORDINATOR.getByName(id);
    try {
      const owner = await coordinator.acquire(crypto.randomUUID());
      if (owner.status !== "acquired") throw new Error("lease missing");
      await compute.perform(owner.token, "mkdir", ["/workspace"]);
      await runInDurableObject(coordinator, async (_instance, state) => {
        const lease =
          await state.storage.get<
            import("../../../src/sandbox/coordinator-lease.js").LeaseState
          >("lease-queue");
        if (!lease?.active) throw new Error("lease missing");
        lease.active.expiresAt = Date.now() - 1;
        await state.storage.put("lease-queue", lease);
      });
      const replies = await Promise.all([
        coordinator.acquire(crypto.randomUUID()),
        coordinator.acquire(crypto.randomUUID()),
      ]);
      expect(
        replies.filter((reply) => reply.status === "acquired"),
      ).toHaveLength(1);
      expect(await compute.inspectCompute()).toEqual({ status: "cold" });
      expect(await coordinator.advanceSourceGeneration(owner.token)).toBeNull();
      for (const reply of replies)
        if (reply.status === "acquired") await coordinator.release(reply.token);
    } finally {
      await compute.destroyCompute({
        purpose: "cleanup",
        correlationId: crypto.randomUUID(),
      });
    }
  });
});
