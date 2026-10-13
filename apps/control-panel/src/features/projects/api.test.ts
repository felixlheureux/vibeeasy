import { formatProjectId } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { MutationOutcomeUnknown } from "@/lib/api/client";
import { requestPreviewStart } from "./api";

afterEach(() => vi.unstubAllGlobals());

const projectId = formatProjectId("019a1234-5678-7000-8000-000000000001");

it("requests human preview-start once through the uncached same-origin client", async () => {
  const result = { preview_url: "https://preview.example/s/private" };
  const fetch = vi.fn(async () => Response.json(result));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;
  expect(await requestPreviewStart(projectId, signal)).toEqual(result);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    `/api/projects/${projectId}/workspace/preview-start`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: projectId }),
      signal,
    },
  );
});

it.each(["transport", "invalid navigation"])(
  "requires inspection after %s without automatic replay",
  async (failure) => {
    const fetch = vi.fn(async () => {
      if (failure === "transport") throw new Error("private transport data");
      return Response.json({ preview_url: "http://invalid.example/s/token" });
    });
    vi.stubGlobal("fetch", fetch);
    await expect(
      requestPreviewStart(projectId, new AbortController().signal),
    ).rejects.toBeInstanceOf(MutationOutcomeUnknown);
    expect(fetch).toHaveBeenCalledOnce();
  },
);
