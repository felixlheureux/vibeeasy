import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../../../src/errors.js";
import { receiveNativeFailure } from "../../../src/sandbox/native-error.js";
import { execNative, waitForNative } from "../../../src/sandbox/native-exec.js";
import {
  nativeFiles,
  readNativeFile,
} from "../../../src/sandbox/native-files.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  supervisedJson,
  withNativeDeadline,
} from "../../../src/sandbox/native-process.js";
import { startDevServer } from "../../../src/sandbox/processes.js";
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

it("443 actual managed startup retains a redacted missing-module tail", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await sandbox.mkdir("/workspace/project");
    await runInDurableObject(
      rawNativeSandbox(sandbox),
      async (_instance, state) => {
        if (!state.container) throw Error("Missing native container");
        await expect(
          supervisedJson(
            state.container,
            "443-unknown-mode",
            {},
            Date.now() + 10_000,
            4096,
          ),
        ).rejects.toMatchObject({
          message: "Native supervision failed (exit 70): Error: invalid_role",
          exit_code: 70,
          phase: "native.supervisor.exit",
        });
      },
    );
    const written = await sandbox.runCommand({
      argv: [
        "node",
        "-e",
        `require('node:fs').writeFileSync('package.json', JSON.stringify({scripts:{dev:'node startup-fixture.cjs'}}));require('node:fs').writeFileSync('startup-fixture.cjs', "console.error('secret=canary');require('./distinctive-443-missing-module.cjs');");`,
      ],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: Date.now() + 10_000,
      maxOutputBytes: 4096,
    });
    expect(written).toMatchObject({
      exit_code: 0,
      execution_outcome: "completed",
    });
    const error = await startDevServer(sandbox).catch((error) => error);
    expect(error.code).toBe("workspace.unavailable");
    const record = sink.mock.calls
      .map(([record]) => record)
      .find((record) => record.event === "workspace.startup_failed");
    expect(record).toMatchObject({
      startup_diagnostic_id: getDiagnosticContext(error)?.startup_diagnostic_id,
      output_category: "module_missing",
    });
    expect(getDiagnosticContext(error)?.startup_failure_reason).toContain(
      "Cannot find module",
    );
    expect(getDiagnosticContext(error)?.startup_diagnostic_delivery).toBe(
      "emitted",
    );
    expect(record.stderr_tail).toContain(
      "Cannot find module './distinctive-443-missing-module.cjs'",
    );
    expect(JSON.stringify(record)).not.toContain("canary");
    expect(
      new TextEncoder().encode(record.stdout_tail + record.stderr_tail).length,
    ).toBeLessThanOrEqual(4096);
    expect(await sandbox.inspectRole("dev")).toBeNull();
  } finally {
    sink.mockRestore();
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "cleanup",
      correlationId: crypto.randomUUID(),
    });
  }
});

it("453 passive cold observation stays quiet without admitting compute", async () => {
  const id = newUuidV7();
  const compute = env.PROJECT_SANDBOX.getByName(id);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await compute.observePreparedSource(Date.now() + 10_000)).toBeNull();
    expect(await compute.inspectGeneration(Date.now() + 10_000)).toBeNull();
    expect(await compute.inspectRole("dev")).toBeNull();
    expect(await compute.roleLogs("dev", 1024)).toMatchObject({
      status: "not_running",
      stdout: "",
      stderr: "",
    });
    expect(await compute.inspectCompute()).toEqual({ status: "cold" });
    expect(sink).not.toHaveBeenCalled();
  } finally {
    sink.mockRestore();
  }
});

it("453 passive native identity failure retains origin and caller fallback without repair", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const compute = rawNativeSandbox(sandbox);
  const sink = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await sandbox.mkdir("/workspace/project");
    expect(await compute.inspectRole("dev")).toBeNull();
    const generation = await compute.inspectGeneration(Date.now() + 10_000);
    await runInDurableObject(compute, async (_instance, state) => {
      if (!state.container) throw Error("Missing container");
      const corrupt = await state.container.exec(
        [
          "node",
          "-e",
          `const fs=require('node:fs');const base='/workspace/.vibeeasy-runtime/${generation}';for(const role of ['dev','semantic']){const dir=base+'/'+role;fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/record.json','{}');}fs.writeFileSync(base+'/dev/stdout','retained dev output');fs.writeFileSync(base+'/dev/stderr','retained error');`,
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      expect((await corrupt.output()).exitCode).toBe(0);
    });
    await runInDurableObject(compute, async (_instance, state) => {
      if (!state.container) throw Error("Missing container");
      const empty = await state.container.exec(
        [
          "node",
          "/opt/vibeeasy-runtime/process-supervisor.mts",
          "logs",
          JSON.stringify({
            generation,
            role: "semantic",
            maxOutputBytes: 1024,
          }),
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      const result = await empty.output();
      expect(result.exitCode).toBe(70);
      expect(new TextDecoder().decode(result.stderr)).toContain(
        "role_logs_unavailable",
      );
    });
    for (const failSink of [false, true]) {
      sink.mockClear();
      sink.mockImplementation(() => {
        if (failSink) throw Error("observation sink unavailable");
      });
      const received = await compute.inspectRole("dev").catch((error) => error);
      expect(received.message).toContain("role_identity_unknown");
      expect(received.diagnostic.phase).toBe("native.observation.inspectRole");
      expect(received.nativeOrigin.status).toBe(
        failSink ? "not_emitted" : "emitted",
      );
      if (!failSink) {
        const records = sink.mock.calls
          .map(([record]) => record)
          .filter((record) => record.event === "platform.error");
        expect(records).toHaveLength(1);
        expect(records[0].error_id).toBe(received.nativeOrigin.error_id);
        expect(JSON.stringify(records[0])).toContain("role_identity_unknown");
        expect(JSON.stringify(records[0])).toContain("project-sandbox.ts");
      }
      let caller: unknown;
      try {
        receiveNativeFailure(received);
      } catch (error) {
        caller = error;
      }
      expect(getDiagnosticContext(caller)?.origin_error_id).toBe(
        failSink ? undefined : received.nativeOrigin.error_id,
      );
      expect(await compute.inspectCompute()).toEqual({ status: "available" });
      expect(await compute.inspectGeneration(Date.now() + 10_000)).toBe(
        generation,
      );
      expect(await compute.inspectDestruction()).toBeNull();
      expect(await compute.roleLogs("dev", 1024)).toMatchObject({
        stdout: "retained dev output",
        stderr: "retained error",
        status: "unknown",
      });
      expect(await compute.roleLogs("dev", 8)).toMatchObject({
        stdout: "tput",
        stderr: "rror",
        truncated: true,
        status: "unknown",
      });
      const observation = await compute.observeWorkspace(Date.now() + 10_000);
      expect(observation.compute).toBe("available");
      expect(observation.dev.error).toBe("role_identity_unknown");
      expect(observation.semantic.error).toBe("role_identity_unknown");
      expect(observation.command.error).toBeNull();
    }
    sink.mockImplementation(() => {});
    await runInDurableObject(compute, async (_instance, state) => {
      if (!state.container) throw Error("Missing container");
      const corrupt = await state.container.exec(
        [
          "node",
          "-e",
          `const fs=require('node:fs');fs.writeFileSync('/workspace/.vibeeasy-runtime/${generation}/dev/record.json','x'.repeat(17000));`,
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      expect((await corrupt.output()).exitCode).toBe(0);
    });
    expect(await compute.roleLogs("dev", 1024)).toMatchObject({
      stdout: "retained dev output",
      status: "unknown",
      process_id: null,
    });
    await runInDurableObject(compute, async (_instance, state) => {
      if (!state.container) throw Error("Missing container");
      const corrupt = await state.container.exec(
        [
          "node",
          "-e",
          `const fs=require('node:fs');const dir='/workspace/.vibeeasy-runtime/${generation}/dev';fs.unlinkSync(dir+'/stdout');fs.symlinkSync(dir+'/stderr',dir+'/stdout');`,
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      expect((await corrupt.output()).exitCode).toBe(0);
      const inspect = await state.container.exec(
        [
          "node",
          "/opt/vibeeasy-runtime/process-supervisor.mts",
          "logs",
          JSON.stringify({ generation, role: "dev", maxOutputBytes: 1024 }),
        ],
        { cwd: "/workspace", env: executionEnvironment() },
      );
      const result = await inspect.output();
      expect(result.exitCode).toBe(70);
      expect(new TextDecoder().decode(result.stderr)).toContain("ELOOP");
    });
  } finally {
    sink.mockRestore();
    await compute.destroyCompute({
      purpose: "cleanup",
      correlationId: crypto.randomUUID(),
    });
  }
});
