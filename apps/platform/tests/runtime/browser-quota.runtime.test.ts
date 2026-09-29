import { evictDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("user browser quota ledger", () => {
  it("atomically bounds parallel cross-Project claims and fences releases", async () => {
    const id = env.BROWSER_QUOTA.idFromName(crypto.randomUUID());
    const stub = env.BROWSER_QUOTA.get(id);
    const requests = Array.from({ length: 12 }, (_, i) =>
      stub.claim(`project-${i}`, `generation-${i}`, 2),
    );
    expect((await Promise.all(requests)).filter(Boolean)).toHaveLength(2);
    expect(await stub.entries()).toHaveLength(2);
    await evictDurableObject(stub);
    const restarted = env.BROWSER_QUOTA.get(id);
    expect(await restarted.entries()).toHaveLength(2);
    const first = (await restarted.entries())[0];
    if (!first) throw new Error("missing claim");
    expect(
      await restarted.publish(first.projectId, first.generation, "session"),
    ).toBe(true);
    await restarted.release(first.projectId, "wrong-generation");
    expect(await restarted.entries()).toHaveLength(2);
    await restarted.release(first.projectId, first.generation);
    expect(await restarted.claim("replacement", "next-generation", 2)).toBe(
      true,
    );
  });
});
