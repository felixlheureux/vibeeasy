import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CloudflareFixture,
  type ContainerInstanceObservation,
} from "./providers/cloudflare.js";

const row = {
  id: "do-123",
  name: "project-123",
  state: "running",
  location: "iad09",
  version: 4,
  created: "2026-09-24T10:00:00Z",
};

const expectedObservation: ContainerInstanceObservation = {
  durableObjectId: "do-123",
  name: "project-123",
  state: "running",
  location: "iad09",
  version: "4",
  created: "2026-09-24T10:00:00Z",
};

function fixture(
  rows: unknown[] = [row],
  options: { destructiveTestsAllowed?: boolean } = {
    destructiveTestsAllowed: true,
  },
) {
  const cloud = new CloudflareFixture({
    accountId: "test",
    apiToken: "test",
    containerApplicationId: "test",
    platformServiceName: "test",
    destructiveTestsAllowed: options.destructiveTestsAllowed ?? true,
  } as never);
  const io = cloud as unknown as {
    wrangler(args: string[]): Promise<string>;
    destroy(
      name: string,
      purpose: "owned_test_reset" | "cleanup",
    ): Promise<void>;
  };
  const query = vi
    .spyOn(io, "wrangler")
    .mockResolvedValue(JSON.stringify(rows));
  const destroy = vi.spyOn(io, "destroy").mockResolvedValue();
  return { cloud, query, destroy };
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("Cloudflare fixture telemetry and diagnostics", () => {
  it("normalizes Wrangler JSON into container instance observations", async () => {
    const { cloud, query } = fixture();
    const observation = await cloud.observeProviderTelemetry(
      row.name,
      "ready-check",
    );
    expect(observation).toEqual(expectedObservation);
    expect(query).toHaveBeenCalledWith([
      "containers",
      "instances",
      "test",
      "--json",
      "--search",
      row.name,
    ]);
  });

  it("handles nameless rows as missing DO identity", async () => {
    const { cloud } = fixture([{ ...row, name: null, id: "orphan-id" }]);
    const diag = await cloud.inspectDiagnostics();
    expect(diag.instances).toEqual([
      {
        ...expectedObservation,
        durableObjectId: null,
        name: null,
      },
    ]);
  });

  it("logs CLOUD_PLACEMENT telemetry on observation", async () => {
    const consoleSpy = vi.spyOn(console, "info");
    const { cloud } = fixture();
    await cloud.observeProviderTelemetry(row.name, "phase-test");
    expect(consoleSpy).toHaveBeenCalledWith(
      "CLOUD_PLACEMENT",
      expect.stringContaining('"phase":"phase-test"'),
    );
  });

  it("returns undefined and logs CLOUD_PROVIDER_TELEMETRY_LAG on query error without throwing", async () => {
    const warnSpy = vi.spyOn(console, "warn");
    const { cloud, query } = fixture();
    query.mockRejectedValue(new Error("Wrangler network timeout"));
    const observation = await cloud.observeProviderTelemetry(
      row.name,
      "timeout-check",
    );
    expect(observation).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      "CLOUD_PROVIDER_TELEMETRY_LAG",
      expect.stringContaining("Wrangler network timeout"),
    );
  });

  it("inspectDiagnostics returns matchedInstance and instances", async () => {
    const { cloud } = fixture([
      row,
      { ...row, name: "other-project", id: "do-456" },
    ]);
    const diag = await cloud.inspectDiagnostics(row.name);
    expect(diag.matchedInstance).toEqual(expectedObservation);
    expect(diag.instances?.length).toBe(2);
    expect(diag.error).toBeUndefined();
  });

  it("inspectDiagnostics captures query errors without throwing", async () => {
    const { cloud, query } = fixture();
    query.mockRejectedValue(new Error("API 500"));
    const diag = await cloud.inspectDiagnostics(row.name);
    expect(diag.matchedInstance).toBeUndefined();
    expect(diag.instances).toBeUndefined();
    expect(diag.error).toContain("API 500");
  });
});

describe("Cloudflare physical state destruction and cleanup", () => {
  it("destroys physical container state and logs CLOUD_DESTROY", async () => {
    const infoSpy = vi.spyOn(console, "info");
    const { cloud, destroy } = fixture();
    await cloud.destroyPhysicalState(row.name);
    expect(destroy).toHaveBeenCalledWith(row.name, "owned_test_reset");
    expect(infoSpy).toHaveBeenCalledWith(
      "CLOUD_DESTROY",
      expect.stringContaining(row.name),
    );
  });

  it("fails safety assertion when destructiveTestsAllowed is not true", async () => {
    const { cloud } = fixture([row], { destructiveTestsAllowed: false });
    await expect(cloud.destroyPhysicalState(row.name)).rejects.toThrow(
      "SAFETY: Destructive Cloudflare action attempted",
    );
  });

  it("cleans up physical container without waiting on Wrangler instance query", async () => {
    const { cloud, destroy, query } = fixture();
    await cloud.cleanup(row.name);
    expect(destroy).toHaveBeenCalledWith(row.name, "cleanup");
    expect(query).not.toHaveBeenCalled();
  });

  it("throws AggregateError if destroy fails during cleanup", async () => {
    const { cloud, destroy } = fixture();
    destroy.mockRejectedValue(new Error("destroy failed"));
    await expect(cloud.cleanup(row.name)).rejects.toThrow(
      "Cloudflare cleanup action(s) failed",
    );
  });
});
