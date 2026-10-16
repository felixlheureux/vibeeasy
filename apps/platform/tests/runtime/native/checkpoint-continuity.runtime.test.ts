import { evictDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  rawNativeSandbox,
} from "./lease-fixture.js";

it("keeps an exact covered source position across DO eviction and rejects stale coverage", async () => {
  const id = newUuidV7();
  let sandbox = await leasedNativeSandbox(id);
  const until = () => Date.now() + 30_000;
  const path = "/workspace/project/value";
  const saved = {
    checkpointId: newUuidV7(),
    backupId: newUuidV7(),
    commitSha: "a".repeat(40),
    archiveSha256: "b".repeat(64),
  };
  try {
    await sandbox.mkdir("/workspace/project", until());
    await sandbox.establishSourceContinuity(until());
    await sandbox.writeSource(path, new TextEncoder().encode("saved"), until());
    const position = await sandbox.checkpointContinuityPosition(until());
    expect(
      await sandbox.coverCheckpointContinuity(position, saved, until()),
    ).toBe(true);
    await evictDurableObject(rawNativeSandbox(sandbox));
    sandbox = currentNativeSandbox(id);
    expect(await sandbox.inspectCheckpointCoverage(position, saved)).toBe(true);
    const bytes = await sandbox.readSource(path, 128, until());
    expect(bytes && new TextDecoder().decode(bytes)).toBe("saved");
    await sandbox.writeSource(
      path,
      new TextEncoder().encode("new work"),
      until(),
    );
    expect(
      await sandbox.coverCheckpointContinuity(position, saved, until()),
    ).toBe(false);
    expect(await sandbox.inspectCheckpointCoverage(position, saved)).toBe(true);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});
