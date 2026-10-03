import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  leasedNativeSandbox,
  nativeLeaseToken,
} from "../native/lease-fixture.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";

// Explicit public-internet acceptance, separate from local native correctness.
it("reaches the public npm registry over permitted HTTPS", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  try {
    await stub.ensureCompute(Date.now() + 10000);
    await stub.holdWork(nativeLeaseToken(id), Date.now() + 60000);
    const registry = await stub.runCommand({
      argv: [
        "curl",
        "--silent",
        "--show-error",
        "--fail",
        "--max-time",
        "10",
        "--output",
        "/dev/null",
        "--write-out",
        "%{http_code}",
        "https://registry.npmjs.org/vite/latest",
      ],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: Date.now() + 20000,
      maxOutputBytes: 8192,
    });
    expectCompletedNativeCommand(registry);
    expect(registry).toMatchObject({ stdout: "200" });
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});
