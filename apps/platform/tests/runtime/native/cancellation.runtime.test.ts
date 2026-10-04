import { env } from "cloudflare:workers";
import { it } from "vitest";
import { assertNativeCancellation } from "./cancellation-fixture.js";
import { leasedNativeSandbox, rawNativeSandbox } from "./lease-fixture.js";

it("bounds held real native output after exit without signalling the exited handle", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  try {
    await stub.ensureCompute();
    await stub.mkdir("/workspace/project");
    await assertNativeCancellation(rawNativeSandbox(stub));
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});
