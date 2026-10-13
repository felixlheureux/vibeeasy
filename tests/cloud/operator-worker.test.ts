import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import operator from "./providers/operator-worker.js";

const projectId = "01a10411-2cf2-7eb8-bde0-d359f5378369";
const key = `development-db/v1/${projectId}/${"a".repeat(64)}.sql`;
function fixture() {
  return {
    PLATFORM_OPERATIONS: { destroyWorkspaceCompute: vi.fn() },
    SOURCE_BACKUPS: {
      delete: vi.fn(async (_keys: string[]) => {}),
      head: vi.fn(
        async (_key: string): Promise<{ size: number } | null> => null,
      ),
      get: vi.fn(async () => null),
    },
    SNAPSHOTS: {
      list: vi.fn(
        async (_options: {
          prefix: string;
          limit: number;
        }): Promise<{ objects: { key: string }[]; truncated: boolean }> => ({
          objects: [],
          truncated: false,
        }),
      ),
      delete: vi.fn(async () => {}),
      head: vi.fn(async (): Promise<{ size: number } | null> => null),
      get: vi.fn(
        async (): Promise<{
          size: number;
          body: ReadableStream<Uint8Array>;
        } | null> => null,
      ),
    },
  };
}
const request = (keys: unknown) =>
  new Request("http://127.0.0.1/delete-snapshots", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ project_id: projectId, keys }),
  });
describe("private owned snapshot cleanup operator", () => {
  it("deletes only scoped recorded keys and confirms absence", async () => {
    const env = fixture();
    const response = await operator.fetch(request([key]), env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 1 });
    expect(env.SNAPSHOTS.delete).toHaveBeenCalledWith([key]);
    expect(env.SNAPSHOTS.head).toHaveBeenCalledWith(key);
  });
  it.each(
    [
      [key.replace(projectId, "01a1040e-472c-7a89-9cb2-592f5adbd1f2")],
      [key.replace("/v1/", "/v1/../")],
      [key.replace("a".repeat(64), "arbitrary")],
      Array(1001).fill(key),
      null,
    ].map((keys) => ({ keys })),
  )(
    "refuses unowned or unbounded selectors before effects",
    async ({ keys }) => {
      const env = fixture();
      expect((await operator.fetch(request(keys), env)).status).toBe(400);
      expect(env.SNAPSHOTS.delete).not.toHaveBeenCalled();
    },
  );
  it("does not certify deletion while an object still exists", async () => {
    const env = fixture();
    env.SNAPSHOTS.head.mockResolvedValue({ size: 1 });
    expect((await operator.fetch(request([key]), env)).status).toBe(409);
  });
  it("preserves an unknown provider result as failure", async () => {
    const env = fixture();
    env.SNAPSHOTS.delete.mockRejectedValue(new Error("response lost"));
    await expect(operator.fetch(request([key]), env)).rejects.toThrow(
      "response lost",
    );
    expect(env.SNAPSHOTS.head).not.toHaveBeenCalled();
  });
});

describe("private owned snapshot inspection", () => {
  const marker = "LIFECYCLE_cloud-12345678_1";
  const inspect = (overrides: Record<string, unknown> = {}) =>
    new Request("http://127.0.0.1/inspect-snapshot", {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId,
        key,
        marker,
        ...overrides,
      }),
    });
  it("verifies artifact bytes without returning SQL", async () => {
    const env = fixture();
    const bytes = new TextEncoder().encode(
      `INSERT INTO notes VALUES ('${marker}');`,
    );
    env.SNAPSHOTS.get.mockResolvedValue({
      size: bytes.length,
      body: new Blob([bytes]).stream(),
    });
    const response = await operator.fetch(inspect(), env);
    expect(response.status).toBe(200);
    const result = await response.json();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    expect(result).toEqual({
      sizeBytes: bytes.length,
      markerFound: true,
      sha256: Array.from(digest, (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
    });
    expect(JSON.stringify(result)).not.toContain(marker);
    expect(env.SNAPSHOTS.delete).not.toHaveBeenCalled();
  });
  it.each([
    { project_id: "wrong" },
    { key: key.replace(projectId, "01a1040e-472c-7a89-9cb2-592f5adbd1f2") },
    { marker: "arbitrary SQL" },
  ])("rejects selectors before R2 access: %j", async (input) => {
    const env = fixture();
    expect((await operator.fetch(inspect(input), env)).status).toBe(400);
    expect(env.SNAPSHOTS.get).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "bounds both declared and actual bytes (declared oversize: %j)",
    async (declared) => {
      const env = fixture();
      const cancel = vi.fn();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          if (!declared)
            controller.enqueue(
              new Uint8Array(
                DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes + 1,
              ),
            );
        },
        cancel,
      });
      env.SNAPSHOTS.get.mockResolvedValue({
        size: declared
          ? DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes + 1
          : 1,
        body,
      });
      expect((await operator.fetch(inspect(), env)).status).toBe(413);
      expect(cancel).toHaveBeenCalled();
    },
  );
  it("reports absence without claiming verification", async () => {
    expect((await operator.fetch(inspect(), fixture())).status).toBe(404);
  });
});

describe("private source-only snapshot absence inspection", () => {
  const inspect = (id: string) =>
    new Request("http://127.0.0.1/inspect-snapshot-absence", {
      method: "POST",
      body: JSON.stringify({ project_id: id }),
    });
  it("bounds R2 listing to the exact Project prefix and rejects invalid identity", async () => {
    const env = fixture();
    expect((await operator.fetch(inspect("invalid"), env)).status).toBe(400);
    expect(env.SNAPSHOTS.list).not.toHaveBeenCalled();
    const result = await operator.fetch(inspect(projectId), env);
    expect(await result.json()).toEqual({ absent: true });
    expect(env.SNAPSHOTS.list).toHaveBeenCalledWith({
      prefix: `development-db/v1/${projectId}/`,
      limit: 1,
    });
  });
  it.each([
    { objects: [{ key }], truncated: false },
    { objects: [], truncated: true },
  ])(
    "never certifies absence from a nonempty or truncated page",
    async (result) => {
      const env = fixture();
      env.SNAPSHOTS.list.mockResolvedValue(result);
      expect(
        await (await operator.fetch(inspect(projectId), env)).json(),
      ).toEqual({ absent: false });
    },
  );
});

describe("private recorded source backup operator", () => {
  const sourceKey =
    "development-source/v1/01a10411-2cf2-4eb8-bde0-d359f5378369.tar.zst";
  const sourceRequest = (
    path: string,
    overrides: Record<string, unknown> = {},
  ) =>
    new Request(`http://127.0.0.1/${path}`, {
      method: "POST",
      body: JSON.stringify({
        project_id: projectId,
        key: sourceKey,
        keys: [sourceKey],
        ...overrides,
      }),
    });
  it("inspects the exact recorded object without collecting its archive", async () => {
    const env = fixture();
    env.SOURCE_BACKUPS.head.mockResolvedValue({ size: 42 });
    expect(
      await (await operator.fetch(sourceRequest("inspect-source"), env)).json(),
    ).toEqual({ sizeBytes: 42 });
    expect(env.SOURCE_BACKUPS.head).toHaveBeenCalledWith(sourceKey);
    expect(env.SOURCE_BACKUPS.get).not.toHaveBeenCalled();
    expect(env.SNAPSHOTS.head).not.toHaveBeenCalled();
  });
  it("deletes recorded source keys and verifies absence independently of DB artifacts", async () => {
    const env = fixture();
    expect(
      await (await operator.fetch(sourceRequest("delete-source"), env)).json(),
    ).toEqual({ deleted: 1 });
    expect(env.SOURCE_BACKUPS.delete).toHaveBeenCalledWith([sourceKey]);
    expect(env.SOURCE_BACKUPS.head).toHaveBeenCalledWith(sourceKey);
    expect(env.SNAPSHOTS.delete).not.toHaveBeenCalled();
  });
  it.each([
    { project_id: "wrong" },
    { keys: ["development-source/v1/../secret"] },
    { keys: [key] },
    { keys: Array(1001).fill(sourceKey) },
  ])("rejects invalid or unbounded recorded selectors: %j", async (input) => {
    const env = fixture();
    expect(
      (await operator.fetch(sourceRequest("delete-source", input), env)).status,
    ).toBe(400);
    expect(env.SOURCE_BACKUPS.delete).not.toHaveBeenCalled();
  });
  it("fails cleanup if an object remains or deletion is unknown", async () => {
    const env = fixture();
    env.SOURCE_BACKUPS.head.mockResolvedValue({ size: 42 });
    expect(
      (await operator.fetch(sourceRequest("delete-source"), env)).status,
    ).toBe(409);
    env.SOURCE_BACKUPS.delete.mockRejectedValue(new Error("response lost"));
    await expect(
      operator.fetch(sourceRequest("delete-source"), env),
    ).rejects.toThrow("response lost");
  });
});

describe("private exact archive copy", () => {
  const sourceKey = `development-source/v1/${projectId}.tar.zst`;
  const copy = (key: unknown = sourceKey) =>
    new Request("http://127.0.0.1/copy-source", {
      method: "POST",
      body: JSON.stringify({ project_id: projectId, key }),
    });
  it("rejects malformed selectors before source R2 access", async () => {
    const env = fixture();
    expect(
      (await operator.fetch(copy("development-source/v1/../other"), env))
        .status,
    ).toBe(400);
    expect(env.SOURCE_BACKUPS.get).not.toHaveBeenCalled();
  });
  it("returns absent without any compute mutation", async () => {
    const env = fixture();
    expect((await operator.fetch(copy(), env)).status).toBe(404);
    expect(
      env.PLATFORM_OPERATIONS.destroyWorkspaceCompute,
    ).not.toHaveBeenCalled();
    expect(env.SOURCE_BACKUPS.delete).not.toHaveBeenCalled();
  });
});
