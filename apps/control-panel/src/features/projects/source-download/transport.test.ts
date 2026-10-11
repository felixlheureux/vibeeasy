import { newId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { downloadProjectSource } from "../api";
import { checkpointArchiveToZip } from "./archive";

vi.mock("./archive", () => ({ checkpointArchiveToZip: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
const id = newId("project");
const headers = {
  "Content-Type": "application/octet-stream",
  "X-VibeEasy-Source-Size": "4",
  "X-VibeEasy-Source-SHA256": "a".repeat(64),
  "X-VibeEasy-Source-Commit": "b".repeat(40),
};
it("uses only private same-origin transport and passes recorded metadata to the codec", async () => {
  const response = new Response("data", { headers });
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  const blob = new Blob(["zip"]);
  vi.mocked(checkpointArchiveToZip).mockResolvedValue(blob);
  const controller = new AbortController();
  expect(await downloadProjectSource(id, controller.signal)).toEqual({
    blob,
    commit: "b".repeat(40),
  });
  expect(fetch).toHaveBeenCalledWith(`/api/projects/${id}/source-archive`, {
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/octet-stream" },
    signal: controller.signal,
  });
  expect(checkpointArchiveToZip).toHaveBeenCalledWith(
    response.body,
    { size: 4, sha256: "a".repeat(64) },
    controller.signal,
  );
});
it.each([
  { "X-VibeEasy-Source-Size": "17000000" },
  { "X-VibeEasy-Source-Size": "no" },
  { "X-VibeEasy-Source-SHA256": "bad" },
  { "X-VibeEasy-Source-Commit": "bad" },
  { "Content-Type": "text/html" },
])(
  "rejects malformed/oversized metadata before conversion and cancels stream %j",
  async (invalid) => {
    const cancel = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(new ReadableStream({ cancel }), {
          headers: { ...headers, ...invalid },
        }),
      ),
    );
    await expect(
      downloadProjectSource(id, new AbortController().signal),
    ).rejects.toThrow();
    expect(checkpointArchiveToZip).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
  },
);
