import { runInDurableObject } from "cloudflare:test";
import type { env } from "cloudflare:workers";
import { expect } from "vitest";
import { waitForNative } from "../../../src/sandbox/native-exec.js";
import { boundedBytes } from "../../../src/sandbox/native-io.js";
import { rawNativeSandbox } from "./lease-fixture.js";

// Fault injection and outer-namespace process observations belong to the test
// controller. Customer commands cannot edit image tooling or root role records.
export async function fixtureCommand(
  stub: ReturnType<typeof env.PROJECT_SANDBOX.getByName>,
  argv: [string, ...string[]],
) {
  return runInDurableObject(
    rawNativeSandbox(stub),
    async (_instance, state) => {
      if (!state.container) throw Error("Container missing");
      const signal = AbortSignal.timeout(10_000);
      const process = await state.container.exec(argv, { signal });
      const [stdout, stderr, exitCode] = await Promise.all([
        boundedBytes(process.stdout, 4096, signal),
        boundedBytes(process.stderr, 4096, signal),
        waitForNative(process.exitCode, signal),
      ]);
      const output = {
        exit_code: exitCode,
        stdout: new TextDecoder().decode(stdout),
        stderr: new TextDecoder().decode(stderr),
      };
      expect(output.exit_code, output.stderr).toBe(0);
      return output;
    },
  );
}
