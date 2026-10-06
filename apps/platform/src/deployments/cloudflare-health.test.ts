import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { afterEach, expect, it, vi } from "vitest";
import { CloudflareCandidateHealth } from "./cloudflare-health.js";

const runtime = DEFAULT_RUNTIME_CONFIG.deployments;
afterEach(() => vi.useRealTimers());

it("healths only the exact candidate with a credential-free GET and strict body", async () => {
  const fetch = vi.fn(async (_request: Request) =>
    Response.json({ status: "ok" }),
  );
  const get = vi.fn(() => ({ fetch }));
  await new CloudflareCandidateHealth({ get }, runtime).verify(
    "exact-B",
    new AbortController().signal,
  );
  expect(get).toHaveBeenCalledWith("exact-B");
  const request = fetch.mock.calls[0]?.[0] as Request | undefined;
  expect(request?.url).toBe("https://candidate.internal/health");
  expect(request?.method).toBe("GET");
  expect(request?.redirect).toBe("manual");
  if (!request) throw new Error("Missing request");
  expect([...request.headers.keys()]).toEqual(["accept", "cache-control"]);
});

it.each([
  "redirect",
  "html",
  "wrong_body",
  "oversized",
  "stalled_body",
  "stalled_dispatch",
])("%s cannot pass health or outlive the single deadline", async (kind) => {
  vi.useFakeTimers();
  let cancelled = 0;
  const fetch = vi.fn(async (_request: Request) => {
    if (kind === "stalled_dispatch") return new Promise<Response>(() => {});
    if (kind === "redirect")
      return new Response(null, {
        status: 302,
        headers: { location: "https://elsewhere/" },
      });
    if (kind === "html") return new Response("ok");
    if (kind === "wrong_body") return Response.json({ status: "bad" });
    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          if (kind === "oversized") controller.enqueue(new Uint8Array(1025));
        },
        cancel() {
          cancelled++;
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), runtime.healthTimeoutMs);
  const result = new CloudflareCandidateHealth(
    { get: () => ({ fetch }) },
    runtime,
  ).verify("B", controller.signal);
  const check = expect(result).rejects.toMatchObject({
    code: "deployment.failed",
    outcome: "safe",
  });
  await vi.advanceTimersByTimeAsync(runtime.healthTimeoutMs);
  await check;
  clearTimeout(timer);
  if (kind === "oversized" || kind === "stalled_body")
    expect(cancelled).toBeGreaterThan(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("retries observed unavailability on the same candidate and cancels late responses", async () => {
  vi.useFakeTimers();
  const first = Promise.withResolvers<Response>();
  const fetch = vi
    .fn((_request: Request) => first.promise)
    .mockImplementationOnce(() => first.promise)
    .mockImplementationOnce(async () => Response.json({ status: "ok" }));
  const get = vi.fn(() => ({ fetch }));
  const result = new CloudflareCandidateHealth({ get }, runtime).verify(
    "B",
    new AbortController().signal,
  );
  await vi.advanceTimersByTimeAsync(
    runtime.healthRequestTimeoutMs + runtime.healthRetryDelayMs,
  );
  await result;
  const cancel = vi.fn();
  first.resolve(new Response(new ReadableStream({ cancel })));
  await vi.advanceTimersByTimeAsync(0);
  expect(cancel).toHaveBeenCalledOnce();
  expect(get.mock.calls).toEqual([["B"], ["B"]]);
  expect(vi.getTimerCount()).toBe(0);
});
