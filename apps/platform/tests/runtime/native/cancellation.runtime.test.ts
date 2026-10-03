import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { execNative, waitForNative } from "../../../src/sandbox/native-exec.js";
import { nativeFiles } from "../../../src/sandbox/native-files.js";
import {
  boundedBytes,
  executionEnvironment,
} from "../../../src/sandbox/native-io.js";
import { withNativeDeadline } from "../../../src/sandbox/native-process.js";
import { leasedNativeSandbox, rawNativeSandbox } from "./lease-fixture.js";

it("bounds held real native output after exit without signalling the exited handle", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  try {
    await stub.ensureCompute();
    await runInDurableObject(
      rawNativeSandbox(stub),
      async (_instance, state) => {
        const container = state.container;
        if (!container) throw Error("Container missing");
        let nativeAborts = 0;
        let nativeKills = 0;
        let observedExit = false;
        let release!: () => void;
        const barrier = new Promise<void>((resolve) => {
          release = resolve;
        });
        const seam: Pick<Container, "exec"> = {
          exec: async (argv, options) => {
            options?.signal?.addEventListener("abort", () => {
              nativeAborts++;
            });
            const process = await container.exec(argv, options);
            return {
              stdin: process.stdin,
              stdout: process.stdout,
              stderr: process.stderr,
              exitCode: process.exitCode,
              pid: process.pid,
              isPty: process.isPty,
              output: () => process.output(),
              resize: (cols, rows) => process.resize(cols, rows),
              kill: (signal) => {
                nativeKills++;
                process.kill(signal);
              },
            };
          },
        };
        try {
          await expect(
            withNativeDeadline(Date.now() + 3000, async (signal) => {
              const process = await execNative(
                seam,
                [
                  "node",
                  "-e",
                  "process.stdout.write('native stdout');process.stderr.write('native stderr')",
                ],
                {
                  cwd: "/workspace/project",
                  env: executionEnvironment(),
                  signal,
                },
              );
              if (!process.stdout || !process.stderr)
                throw Error("Pipes missing");
              // Explicit consumer fault injection over actual native bytes. This
              // workerd closes exposed pipes at parent exit, even when a descendant
              // retains guest descriptors; it does not naturally reproduce a stall.
              const hold = () =>
                new TransformStream<Uint8Array, Uint8Array>({
                  transform(bytes, controller) {
                    controller.enqueue(bytes);
                  },
                  async flush() {
                    await barrier;
                  },
                });
              try {
                const drains = Promise.all([
                  boundedBytes(
                    process.stdout.pipeThrough(hold()),
                    4096,
                    signal,
                  ),
                  boundedBytes(
                    process.stderr.pipeThrough(hold()),
                    4096,
                    signal,
                  ),
                ]);
                // Draining starts before exit observation, as in the production
                // helper. Only the consumer's EOF processing is held open.
                void drains.catch(() => {});
                await waitForNative(process.exitCode, signal);
                observedExit = true;
                await drains;
              } finally {
                process.kill(9); // The guarded Files cleanup path, after known exit.
              }
            }),
          ).rejects.toThrow("deadline");
          expect(observedExit).toBe(true);
          expect(nativeAborts).toBe(0);
          expect(nativeKills).toBe(0);
        } finally {
          release();
        }
        // Another native exchange on the same DO must remain usable.
        const files = nativeFiles(container);
        await withNativeDeadline(Date.now() + 5000, (signal) =>
          files.writeFile("/workspace/project/after-exit", "usable", {
            signal,
          }),
        );
        expect(
          await (await files.readFile("/workspace/project/after-exit")).text(),
        ).toBe("usable");
        // Inspect actual termination after a live timeout; never replay it.
        let live: ExecProcess | undefined;
        await expect(
          withNativeDeadline(Date.now() + 1000, async (signal) => {
            live = await execNative(seam, ["/bin/sleep", "10"], {
              cwd: "/workspace",
              env: executionEnvironment(),
              stdout: "ignore",
              stderr: "ignore",
              signal,
            });
            await waitForNative(live.exitCode, signal);
          }),
        ).rejects.toThrow("unknown after deadline");
        expect(nativeAborts).toBe(1);
        if (!live) throw Error("Live native process was not admitted");
        const exited = live;
        const code = await withNativeDeadline(Date.now() + 5000, (signal) =>
          waitForNative(exited.exitCode, signal),
        );
        expect(Number.isInteger(code)).toBe(true);
        exited.kill(9);
        expect(nativeAborts).toBe(1);
        expect(nativeKills).toBe(0);
      },
    );
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});
