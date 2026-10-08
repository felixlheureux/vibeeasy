import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { resolveRuntimeConfig } from "@vibeeasy/config";
import { describe, expect, it } from "vitest";
import {
  type BrowserQuotaLedger,
  pendingClaimTtlMs,
} from "../../src/browser/quota.js";

describe("user browser quota ledger", () => {
  it("derives pending retention from configured idle and operation timing", () => {
    const baseline = resolveRuntimeConfig();
    const longerIdle = resolveRuntimeConfig({
      browser: { sessionIdleTimeoutMs: 120_000 },
    });
    expect(pendingClaimTtlMs(baseline)).toBe(270_000);
    expect(pendingClaimTtlMs(longerIdle)).toBe(330_000);
  });
  it("atomically bounds parallel cross-Project claims and fences releases", async () => {
    const id = env.BROWSER_QUOTA.idFromName(crypto.randomUUID());
    const stub = env.BROWSER_QUOTA.get(id);
    const requests = Array.from({ length: 12 }, (_, i) =>
      stub.claim(`project-${i}`, `generation-${i}`, 2, 180_000),
    );
    expect((await Promise.all(requests)).filter(Boolean)).toHaveLength(2);
    expect(await stub.entries()).toHaveLength(2);
    await evictDurableObject(stub);
    const restarted = env.BROWSER_QUOTA.get(id);
    expect(await restarted.entries()).toHaveLength(2);
    const first = (await restarted.entries())[0];
    if (!first) throw new Error("missing claim");
    expect(
      await restarted.beginAcquire(first.projectId, first.generation),
    ).toBe(true);
    expect(
      await restarted.publish(first.projectId, first.generation, "session"),
    ).toBe(true);
    await restarted.release(first.projectId, "wrong-generation");
    expect(await restarted.entries()).toHaveLength(2);
    await restarted.release(first.projectId, first.generation);
    expect(
      await restarted.claim("replacement", "next-generation", 2, 180_000),
    ).toBe(true);
  });

  it("retains pending claims before expiry and reclaims only pending rows after expiry", async () => {
    const stub = env.BROWSER_QUOTA.getByName(crypto.randomUUID());
    const ttlMs = pendingClaimTtlMs(resolveRuntimeConfig());
    expect(await stub.claim("pending", "g1", 1, ttlMs)).toBe(true);
    expect(await stub.claim("next", "g2", 1, ttlMs)).toBe(false);
    await runInDurableObject(stub, (_ledger, state) => {
      state.storage.sql.exec(
        "UPDATE browser_slots SET claimed_at = ? WHERE project_id = ?",
        Date.now() - ttlMs - 1,
        "pending",
      );
    });
    expect(await stub.claim("next", "g2", 1, ttlMs)).toBe(true);
    expect((await stub.entries()).map((entry) => entry.projectId)).toEqual([
      "next",
    ]);
    expect(await stub.publish("next", "g2", "live-session")).toBe(false);
    expect(await stub.beginAcquire("next", "g2")).toBe(true);
    expect(await stub.publish("next", "g2", "live-session")).toBe(true);
    expect(await stub.claim("another", "g3", 1, ttlMs)).toBe(false);
  });

  it("never time-reclaims a claim after provider acquisition begins", async () => {
    const stub = env.BROWSER_QUOTA.getByName(crypto.randomUUID());
    const ttlMs = pendingClaimTtlMs(resolveRuntimeConfig());
    expect(await stub.claim("started", "g1", 1, ttlMs)).toBe(true);
    expect(await stub.beginAcquire("started", "g1")).toBe(true);
    await runInDurableObject(stub, (_ledger, state) => {
      state.storage.sql.exec(
        "UPDATE browser_slots SET claimed_at = ? WHERE project_id = ?",
        Date.now() - ttlMs - 1,
        "started",
      );
    });
    expect(await stub.claim("next", "g2", 1, ttlMs)).toBe(false);
    expect((await stub.entries()).map((entry) => entry.projectId)).toEqual([
      "started",
    ]);
    await stub.release("started", "wrong-generation");
    expect(await stub.claim("next", "g2", 1, ttlMs)).toBe(false);
  });

  it("rolls back expired-claim deletion when the insert fails", async () => {
    const stub = env.BROWSER_QUOTA.getByName(crypto.randomUUID());
    const ttlMs = pendingClaimTtlMs(resolveRuntimeConfig());
    expect(await stub.claim("pending", "g1", 1, ttlMs)).toBe(true);
    await runInDurableObject(stub, (ledger: BrowserQuotaLedger, state) => {
      state.storage.sql.exec(
        "UPDATE browser_slots SET claimed_at = ? WHERE project_id = ?",
        Date.now() - ttlMs - 1,
        "pending",
      );
      expect(() =>
        ledger.claim("new", null as unknown as string, 1, ttlMs),
      ).toThrow();
    });
    expect((await stub.entries()).map((entry) => entry.projectId)).toEqual([
      "pending",
    ]);
  });
});
