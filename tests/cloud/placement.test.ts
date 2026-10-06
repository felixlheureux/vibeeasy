import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CloudflareFixture,
  type ContainerInstanceObservation,
} from "./providers/cloudflare.js";

const row = {
  id: "a".repeat(64),
  application_id: "test",
  image: "registry.example/image@sha256:abc",
  name: "019939a0-3d00-7000-8000-000000000001",
  status: { state: "running" },
  location: { name: "iad09" },
  started_at: "2026-09-24T10:00:00Z",
};

const expectedObservation: ContainerInstanceObservation = {
  durableObjectId: row.id,
  name: "019939a0-3d00-7000-8000-000000000001",
  state: "running",
  location: "iad09",
  version: null,
  image: row.image,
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
    destroy(
      name: string,
      purpose: "owned_test_reset" | "cleanup",
    ): Promise<void>;
  };
  const query = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ success: true, result: rows }),
    );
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
  it("normalizes native API results into container instance observations", async () => {
    const { cloud, query } = fixture();
    const observation = await cloud.observeProviderTelemetry(
      row.name,
      "ready-check",
    );
    expect(observation).toEqual(expectedObservation);
    const url = new URL(String(query.mock.calls[0]?.[0]));
    expect(url.pathname).toBe(
      "/client/v4/accounts/test/containers/applications/test/instances-v2",
    );
    expect(url.searchParams.get("name_prefix")).toBe(row.name);
    expect(url.searchParams.get("per_page")).toBe("100");
  });

  it("retains the native actor identity when its optional name is absent", async () => {
    const { cloud } = fixture([{ ...row, name: undefined }]);
    const diag = await cloud.inspectDiagnostics();
    expect(diag.instances).toEqual([
      {
        ...expectedObservation,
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
    query.mockRejectedValue(new Error("provider network timeout"));
    const observation = await cloud.observeProviderTelemetry(
      row.name,
      "timeout-check",
    );
    expect(observation).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      "CLOUD_PROVIDER_TELEMETRY_LAG",
      expect.stringContaining("provider network timeout"),
    );
  });

  it("inspectDiagnostics returns matchedInstance and instances", async () => {
    const { cloud } = fixture([
      row,
      { ...row, name: "other-project", id: "b".repeat(64) },
    ]);
    const diag = await cloud.inspectDiagnostics(row.name);
    expect(diag.matchedInstance).toEqual(expectedObservation);
    expect(diag.instances?.length).toBe(1);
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

describe("native instance inventory bounds and ownership", () => {
  it("follows bounded provider pagination and keeps exact-name selection", async () => {
    const { cloud, query } = fixture();
    query.mockImplementationOnce(async () =>
      Response.json({
        success: true,
        result: [{ ...row, name: `${row.name}-suffix` }],
        result_info: { next_page_token: "next" },
      }),
    );
    const result = await cloud.inspectDiagnostics(row.name);
    expect(result.matchedInstance).toEqual(expectedObservation);
    expect(query).toHaveBeenCalledTimes(2);
    expect(
      new URL(String(query.mock.calls[1]?.[0])).searchParams.get("page_token"),
    ).toBe("next");
  });
  it("rejects an instance belonging to another application", async () => {
    const { cloud } = fixture([{ ...row, application_id: "other" }]);
    expect((await cloud.inspectDiagnostics(row.name)).error).toContain(
      "identity/state",
    );
  });
  it("rejects failed provider results rather than treating them as no compute", async () => {
    const { cloud, query } = fixture();
    query.mockImplementation(async () =>
      Response.json({ success: false }, { status: 403 }),
    );
    const result = await cloud.inspectDiagnostics(row.name);
    expect(result.instances).toBeUndefined();
    expect(result.error).toContain("HTTP 403");
  });
  it("fails explicitly when pagination exceeds the inspection bound", async () => {
    const { cloud, query } = fixture();
    query.mockImplementation(async () =>
      Response.json({
        success: true,
        result: [],
        result_info: { next_page_token: "next" },
      }),
    );
    expect((await cloud.inspectDiagnostics(row.name)).error).toContain(
      "exceeded ten pages",
    );
    expect(query).toHaveBeenCalledTimes(10);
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

  it("cleans up physical container without waiting on instance telemetry", async () => {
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
