import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  newUuidV7,
} from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { createPreviewToken } from "../ide/preview-token.js";
import preview from "../index.js";
import {
  createPreviewReadinessObserver,
  PREVIEW_OBSERVATION_HEADER,
  PREVIEW_RESULT_HEADER,
} from "./preview-readiness.js";
import { getProjectSandbox } from "./runtime.js";

vi.mock("./runtime.js", () => ({ getProjectSandbox: vi.fn() }));
afterEach(() => vi.useRealTimers());

it.each([
  [200, "available", { status: "available", reason: "none" }],
  [
    503,
    "application_unavailable",
    { status: "unavailable", reason: "application_unavailable" },
  ],
  [
    503,
    "development_process_not_running",
    { status: "unavailable", reason: "development_process_not_running" },
  ],
  [
    503,
    "observation_failed",
    { status: "unknown", reason: "observation_failed" },
  ],
  [404, null, { status: "unavailable", reason: "preview_route_unavailable" }],
  [302, null, { status: "unavailable", reason: "preview_route_unavailable" }],
  [
    200,
    "provider-secret",
    { status: "unavailable", reason: "preview_route_unavailable" },
  ],
] as const)(
  "classifies one HEAD response (%s, %s) without reading a body or following redirects",
  async (status, marker, expected) => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }), {
      status,
      headers: marker ? { [PREVIEW_RESULT_HEADER]: marker } : {},
    });
    const request = vi.fn<typeof fetch>(async () => response);
    expect(
      await createPreviewReadinessObserver(
        DEFAULT_RUNTIME_CONFIG.operations,
        request,
      ).observe("https://preview.example/s/signed-token"),
    ).toEqual(expected);
    expect(request).toHaveBeenCalledOnce();
    expect(String(request.mock.calls[0]?.[0])).toBe("https://preview.example/");
    expect(request.mock.calls[0]?.[1]).toMatchObject({
      method: "HEAD",
      redirect: "manual",
      headers: { Cookie: "__Host-ve_preview=signed-token" },
    });
    expect(cancel).toHaveBeenCalledOnce();
  },
);

it("aborts a stuck observation at the existing preview request deadline without retry", async () => {
  vi.useFakeTimers();
  const request = vi.fn<typeof fetch>(
    async (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new Error("provider-private")),
          { once: true },
        );
      }),
  );
  const result = createPreviewReadinessObserver(
    DEFAULT_RUNTIME_CONFIG.operations,
    request,
  ).observe("https://preview.example/s/token");
  await vi.advanceTimersByTimeAsync(
    DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
  );
  expect(await result).toEqual({
    status: "unknown",
    reason: "observation_failed",
  });
  expect(request).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([200, 503])(
  "authenticates the real preview boundary and overwrites customer readiness claims (%s)",
  async (status) => {
    const projectId = formatProjectId(newUuidV7());
    const token = await createPreviewToken(projectId, "secret", {
      purpose: "preview",
    });
    const sandbox = {
      inspectRole: vi.fn(async () => ({ state: "running" })),
      fetch: vi.fn(),
      fetchPreviewObservation: vi.fn(
        async (_request: Request) =>
          new Response(null, {
            status,
            headers: { [PREVIEW_RESULT_HEADER]: "available" },
          }),
      ),
    };
    vi.mocked(getProjectSandbox).mockReturnValue(sandbox as never);
    const host = buildPreviewHost(projectId, "preview.vibeeasy.dev", "prj-");
    const request = vi.fn<typeof fetch>(async (url, init) =>
      preview.request(String(url), init, {
        SANDBOX_ACCESS_SECRET: "secret",
        PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
        PREVIEW_HOST_PREFIX: "prj-",
        VIBEEASY_ENVIRONMENT: "development",
      } as never),
    );
    const result = await createPreviewReadinessObserver(
      DEFAULT_RUNTIME_CONFIG.operations,
      request,
    ).observe(`https://${host}/s/${token}`);
    expect(result).toEqual(
      status === 200
        ? { status: "available", reason: "none" }
        : { status: "unavailable", reason: "application_unavailable" },
    );
    expect(sandbox.fetch).not.toHaveBeenCalled();
    expect(sandbox.fetchPreviewObservation).toHaveBeenCalledOnce();
    const upstream = sandbox.fetchPreviewObservation.mock.calls[0]?.[0] as
      | Request
      | undefined;
    expect(upstream?.url).toBe("http://localhost:5173/");
    expect(upstream?.headers.has("cookie")).toBe(false);
    expect(upstream?.headers.has(PREVIEW_OBSERVATION_HEADER)).toBe(false);
    expect(JSON.stringify(result)).not.toContain(token);
  },
);
