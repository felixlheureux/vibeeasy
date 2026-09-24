import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ActivePlacementWitness,
  CloudflareFixture,
} from "../../../tests/cloud/providers/cloudflare.js";

const row = {
  id: "do-123",
  name: "app-123",
  state: "running",
  location: "iad09",
  version: 4,
  created: "2026-09-24T10:00:00Z",
};
const bootId = "48fa5fa2-6b87-4906-8f29-6b2a4911ecb0";
const readBootId = async () => bootId;
const replacementBootId = "654fc66b-0a2f-4cbb-b823-66f1a6c384c6";
const prior: ActivePlacementWitness = {
  bootId,
  durableObjectId: row.id,
  sandboxName: row.name,
  created: row.created,
  location: row.location,
  version: "4",
};

function fixture(rows: unknown[] = [row]) {
  const cloud = new CloudflareFixture({
    accountId: "test",
    apiToken: "test",
    containerApplicationId: "test",
    platformServiceName: "test",
    destructiveTestsAllowed: true,
  });
  // Stub only the provider I/O, exercising the actual parser and lifecycle logic.
  const io = cloud as unknown as {
    wrangler(args: string[]): Promise<string>;
    destroy(name: string): Promise<void>;
  };
  const query = vi
    .spyOn(io, "wrangler")
    .mockResolvedValue(JSON.stringify(rows));
  const destroy = vi.spyOn(io, "destroy").mockResolvedValue();
  return { cloud, query, destroy };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Cloudflare physical placement observations", () => {
  it("normalizes DO identity and numeric version into an active witness", async () => {
    const { cloud, query } = fixture();
    expect(await cloud.activePlacement(row.name, readBootId)).toEqual(prior);
    expect(query).toHaveBeenCalledWith([
      "containers",
      "instances",
      "test",
      "--json",
      "--search",
      row.name,
    ]);
  });
  it.each(["inactive", "provisioning", "stopping", "failed", "unhealthy"])(
    "never accepts %s as active compute",
    async (state) => {
      const { cloud } = fixture([{ ...row, state }]);
      const assertion = expect(
        cloud.activePlacement(row.name, readBootId),
      ).rejects.toThrow(`"state":"${state}"`);
      await vi.runAllTimersAsync();
      await assertion;
    },
  );
  it("never accepts stopped without location as active compute", async () => {
    const { cloud } = fixture([{ ...row, state: "stopped", location: null }]);
    const assertion = expect(
      cloud.activePlacement(row.name, readBootId),
    ).rejects.toThrow('"state":"stopped"');
    await vi.runAllTimersAsync();
    await assertion;
  });
  it("accepts stopped with location as active placement when live probe verifies compute", async () => {
    const { cloud } = fixture([{ ...row, state: "stopped", location: "iad22" }]);
    expect(await cloud.activePlacement(row.name, readBootId)).toEqual({
      ...prior,
      location: "iad22",
    });
  });
  it.each([null, "", "invalid"])(
    "rejects running rows without a valid creation timestamp (%s)",
    async (created) => {
      await expect(
        fixture([{ ...row, created }]).cloud.activePlacement(
          row.name,
          readBootId,
        ),
      ).rejects.toThrow("created timestamp");
    },
  );
  it("requires a boot ID change with stable DO identity even when created is unchanged", async () => {
    expect(
      await fixture().cloud.assertReplacementPlacement(
        row.name,
        prior,
        async () => replacementBootId,
      ),
    ).toEqual({ ...prior, bootId: replacementBootId });
    await expect(
      fixture([
        { ...row, created: "2026-09-24T10:05:00Z" },
      ]).cloud.assertReplacementPlacement(row.name, prior, readBootId),
    ).rejects.toThrow("boot ID did not change");
    await expect(
      fixture([{ ...row, id: "other-do" }]).cloud.assertReplacementPlacement(
        row.name,
        prior,
        async () => replacementBootId,
      ),
    ).rejects.toThrow("identity change");
  });
  it("rejects invalid boot IDs", async () => {
    await expect(
      fixture().cloud.activePlacement(row.name, async () => ""),
    ).rejects.toThrow("invalid Linux boot ID");
  });
  it("rejects a boot change during provider discovery", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(bootId)
      .mockResolvedValue(replacementBootId);
    const assertion = expect(
      fixture([{ ...row, state: "inactive" }]).cloud.activePlacement(
        row.name,
        read,
      ),
    ).rejects.toThrow("boot changed while observing");
    await vi.runAllTimersAsync();
    await assertion;
  });
  it.each(["inactive", "stopped", "absent"])(
    "accepts post-destroy %s",
    async (state) => {
      const { cloud, destroy } = fixture(
        state === "absent" ? [] : [{ ...row, state }],
      );
      await cloud.destroyPhysicalState(row.name, prior);
      expect(destroy).toHaveBeenCalledWith(row.name);
    },
  );
  it("does not count an unchanged running placement as destroyed", async () => {
    const assertion = expect(
      fixture().cloud.destroyPhysicalState(row.name, prior),
    ).rejects.toThrow("No physical state loss");
    await vi.runAllTimersAsync();
    await assertion;
  });
  it("fails if a replacement appears before intentional recovery", async () => {
    await expect(
      fixture([
        { ...row, created: "2026-09-24T10:05:00Z" },
      ]).cloud.destroyPhysicalState(row.name, prior),
    ).rejects.toThrow("before workspace recovery");
  });
  it.each([
    "running",
    "provisioning",
    "unhealthy",
    "failed",
    "stopping",
    "inactive",
    "stopped",
  ])("cleans up %s and waits for absence", async (state) => {
    const { cloud, query, destroy } = fixture();
    query
      .mockResolvedValueOnce(JSON.stringify([{ ...row, state }]))
      .mockResolvedValue("[]");
    await cloud.cleanup(row.name);
    expect(destroy).toHaveBeenCalledWith(row.name);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
