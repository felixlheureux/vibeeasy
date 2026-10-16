import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  SOURCE_CONTINUITY_KEY,
  SourceContinuity,
} from "../../src/sandbox/source-continuity.js";

describe("source continuity durable evidence", () => {
  const generation = "019b0000-0000-7000-8000-000000000001";
  const replacement = "019b0000-0000-7000-8000-000000000002";
  const saved = {
    checkpointId: "019b0000-0000-7000-8000-000000000003",
    backupId: "019b0000-0000-7000-8000-000000000004",
    commitSha: "a".repeat(40),
    archiveSha256: "b".repeat(64),
  };
  const baseline = {
    id: saved.backupId,
    checkpointId: saved.checkpointId,
    sha256: saved.archiveSha256,
    commitSha: saved.commitSha,
  };
  it("blocks dirty replacement across restart without erasing exact saved coverage", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    await runInDurableObject(stub, async (_instance, state) => {
      const ledger = new SourceContinuity(state.storage);
      await ledger.admit(null, true, null, false);
      await ledger.observe(generation);
      await ledger.dirty();
      const position = await ledger.position(generation);
      expect(await ledger.cover(position, saved)).toBe(true);
      await ledger.dirty();
      await expect(
        ledger.admit(null, false, baseline, false),
      ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    });
    await evictDurableObject(stub);
    await runInDurableObject(stub, async (_instance, state) => {
      const ledger = new SourceContinuity(state.storage);
      await ledger.observe(replacement);
      await expect(
        ledger.admit(replacement, false, baseline, false),
      ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
      expect(await state.storage.get(SOURCE_CONTINUITY_KEY)).toMatchObject({
        risk: true,
        coverage: saved,
      });
    });
  });
  it("allows exact clean cold recovery but refuses another selected archive", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    await runInDurableObject(stub, async (_instance, state) => {
      const ledger = new SourceContinuity(state.storage);
      await ledger.admit(null, true, null, false);
      await ledger.observe(generation);
      await ledger.dirty();
      expect(await ledger.cover(await ledger.position(generation), saved)).toBe(
        true,
      );
      await ledger.admit(null, false, baseline, false);
      await ledger.observe(replacement);
      await ledger.admit(replacement, false, baseline, false);
      await expect(
        ledger.admit(
          null,
          false,
          { ...baseline, sha256: "c".repeat(64) },
          false,
        ),
      ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    });
  });
  it("refuses stale coverage and reconciles only the exact committed receipt", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    await runInDurableObject(stub, async (_instance, state) => {
      const ledger = new SourceContinuity(state.storage);
      await ledger.admit(generation, true, null, false);
      const position = await ledger.position(generation);
      expect(await ledger.cover(position, saved)).toBe(true);
      expect(await ledger.covered(position, saved)).toBe(true);
      expect(
        await ledger.covered(position, {
          ...saved,
          checkpointId: crypto.randomUUID(),
        }),
      ).toBe(false);
      await ledger.dirty();
      expect(await ledger.cover(position, saved)).toBe(false);
      expect(await ledger.covered(position, saved)).toBe(true);
    });
  });
  it.each([undefined, { risk: false }, null])(
    "fails closed for missing/corrupt legacy evidence %j",
    async (value) => {
      const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
      await runInDurableObject(stub, async (_instance, state) => {
        if (value !== undefined)
          await state.storage.put(SOURCE_CONTINUITY_KEY, value);
        const ledger = new SourceContinuity(state.storage);
        await expect(
          ledger.admit(null, false, baseline, false),
        ).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
        });
        await expect(ledger.position(generation)).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
        });
      });
    },
  );
});

it("distinguishes interrupted initial staging from established same-generation source loss", async () => {
  const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
  await runInDurableObject(stub, async (_instance, state) => {
    const ledger = new SourceContinuity(state.storage),
      generation = crypto.randomUUID();
    await ledger.admit(generation, true, null, false);
    await ledger.dirty(); // An interrupted initial template staging command.
    await ledger.admit(generation, true, null, false, undefined, true);
    await ledger.establish(generation);
    await ledger.dirty(); // Acknowledged/potential Working work after preparation.
    await expect(
      ledger.admit(generation, true, null, false, undefined, true),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    expect(await state.storage.get(SOURCE_CONTINUITY_KEY)).toMatchObject({
      risk: true,
      established: true,
    });
  });
});

it("does not treat a different D1 pair with equal archive/SHA as the covered current checkpoint", async () => {
  const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
  await runInDurableObject(stub, async (_instance, state) => {
    const ledger = new SourceContinuity(state.storage),
      generation = crypto.randomUUID();
    const saved = {
      checkpointId: crypto.randomUUID(),
      backupId: crypto.randomUUID(),
      commitSha: "a".repeat(40),
      archiveSha256: "b".repeat(64),
    };
    await ledger.admit(generation, true, null, false);
    expect(await ledger.cover(await ledger.position(generation), saved)).toBe(
      true,
    );
    await expect(
      ledger.admit(
        null,
        false,
        {
          checkpointId: crypto.randomUUID(),
          id: saved.backupId,
          commitSha: saved.commitSha,
          sha256: saved.archiveSha256,
        },
        false,
      ),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
  });
});
