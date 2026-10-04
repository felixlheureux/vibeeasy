import { describe, expect, it, vi } from "vitest";
import operator from "./providers/operator-worker.js";

const projectId = "01a10411-2cf2-7eb8-bde0-d359f5378369";
const key = `development-db/v1/${projectId}/${"a".repeat(64)}.sql`;
function fixture() {
  return {
    PLATFORM_OPERATIONS: { destroyWorkspaceCompute: vi.fn() },
    SNAPSHOTS: {
      delete: vi.fn(async () => {}),
      head: vi.fn(async (): Promise<unknown | null> => null),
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
    env.SNAPSHOTS.head.mockResolvedValue({});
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
