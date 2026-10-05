import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import { execNative, waitForNative } from "../../../src/sandbox/native-exec.js";
import {
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { withNativeDeadline } from "../../../src/sandbox/native-process.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";
import { nativePhase } from "./phase-fixture.js";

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
        cwd: "/workspace",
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
      expect(
        await nativePhase("initial inspect", () => stub.inspectCompute()),
      ).toEqual({ status: "cold" });
      expect(
        await nativePhase("concurrent ensureCompute", () =>
          Promise.all([stub.ensureCompute(), stub.ensureCompute()]),
        ),
      ).toEqual([{ status: "available" }, { status: "available" }]);
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("native container missing");
          const container = state.container;
          await nativePhase("container exec write", () =>
            withNativeDeadline(Date.now() + 10000, async (signal) => {
              const process = await execNative(
                container,
                [
                  "/bin/sh",
                  "-c",
                  "mkdir /workspace/project; printf retained > /workspace/project/native-proof",
                ],
                {
                  cwd: "/workspace",
                  stdout: "ignore",
                  stderr: "ignore",
                  signal,
                },
              );
              expect(await waitForNative(process.exitCode, signal)).toBe(0);
            }),
          );
          const bytes = await nativePhase("Files read", () =>
            withNativeDeadline(Date.now() + 10000, (signal) =>
              readNativeFile(
                nativeFiles(container),
                "/workspace/project/native-proof",
                100,
                signal,
              ),
            ),
          );
          expect(new TextDecoder().decode(bytes ?? undefined)).toBe("retained");
        },
      );
      await nativePhase("holdWork", () =>
        stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000),
      );
      await nativePhase("DO eviction", () =>
        evictDurableObject(rawNativeSandbox(stub)),
      );
      const fresh = currentNativeSandbox(id);
      expect(
        await nativePhase("fresh inspect", () => fresh.inspectCompute()),
      ).toEqual({ status: "starting" });
      expect(
        await nativePhase("fresh ensureCompute", () => fresh.ensureCompute()),
      ).toEqual({ status: "available" });
      await runInDurableObject(
        rawNativeSandbox(fresh),
        async (_instance, state) => {
          if (!state.container) throw new Error("native container missing");
          const container = state.container;
          await nativePhase("container exec verify", () =>
            withNativeDeadline(Date.now() + 10000, async (signal) => {
              const process = await execNative(
                container,
                [
                  "/bin/sh",
                  "-c",
                  "test $(cat /workspace/project/native-proof) = retained",
                ],
                {
                  cwd: "/workspace",
                  stdout: "ignore",
                  stderr: "ignore",
                  signal,
                },
              );
              expect(await waitForNative(process.exitCode, signal)).toBe(0);
            }),
          );
          expect(
            await nativePhase("alarm observation", () =>
              state.storage.getAlarm(),
            ),
          ).not.toBeNull();
        },
      );
      expect(
        await nativePhase("releaseWork", () =>
          fresh.releaseWork(nativeLeaseToken(id)),
        ),
      ).toBe(true);
    } finally {
      await nativePhase("destroyCompute", () =>
        env.PROJECT_SANDBOX.getByName(id).destroyCompute(reason),
      );
    }
    expect(
      await nativePhase("final cold inspect", () =>
        env.PROJECT_SANDBOX.getByName(id).inspectCompute(),
      ),
    ).toEqual({ status: "cold" });
  });
});

describe("native Project lease recycle fence", () => {
  it("settles physical shutdown before granting a concurrent replacement lease", async () => {
    const id = newUuidV7();
    const compute = env.PROJECT_SANDBOX.getByName(id);
    const coordinator = env.PROJECT_COORDINATOR.getByName(id);
    try {
      const owner = await coordinator.acquire(
        crypto.randomUUID(),
        0,
        Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
      );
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
        coordinator.acquire(
          crypto.randomUUID(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
        coordinator.acquire(
          crypto.randomUUID(),
          0,
          Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
        ),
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
