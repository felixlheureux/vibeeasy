import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { afterEach, expect, it, vi } from "vitest";
import { getDiagnosticContext, projectPrivateError } from "../errors.js";
import { Telemetry } from "../observability.js";
import { CloudflareCandidateHealth } from "./cloudflare-health.js";
import { CandidateHealthDeadline, productionHealthPhase } from "./health.js";

const runtime = DEFAULT_RUNTIME_CONFIG.deployments;
afterEach(() => vi.useRealTimers());

async function failedLoop(
  fetch: (request: Request) => Promise<Response>,
  reason: unknown = new CandidateHealthDeadline(),
) {
  vi.useFakeTimers();
  const controller = new AbortController();
  const deadline = setTimeout(
    () => controller.abort(reason),
    runtime.healthTimeoutMs,
  );
  const pending = new CloudflareCandidateHealth(
    { get: () => ({ fetch }) },
    runtime,
  )
    .verify("exact-B", controller.signal)
    .catch((error) => error);
  await vi.advanceTimersByTimeAsync(runtime.healthTimeoutMs);
  const error = await pending;
  clearTimeout(deadline);
  expect(vi.getTimerCount()).toBe(0);
  return error;
}

it.each([
  "status",
  "content_type",
  "json_parse",
  "schema",
  "body_limit",
  "body_read",
])(
  "retains actual health %s evidence and safe status without the response body",
  async (stage) => {
    const fetch = vi.fn(async () => {
      if (stage === "status")
        return new Response("BODY_CANARY", { status: 503 });
      if (stage === "content_type") return new Response("BODY_CANARY");
      if (stage === "json_parse")
        return new Response("BODY_CANARY malformed JSON", {
          headers: { "Content-Type": "application/json" },
        });
      if (stage === "schema")
        return Response.json({ status: "BODY_CANARY", extra: "BODY_CANARY" });
      return new Response(
        new ReadableStream({
          start(controller) {
            if (stage === "body_limit")
              controller.enqueue(new Uint8Array(1025));
            else controller.error(new Error("owned health stream reset"));
          },
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    });
    const error = await failedLoop(fetch);
    const evidence = projectPrivateError(error).evidence;
    expect(evidence.nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fields: expect.objectContaining({
            phase: `health.${stage}`,
            status: stage === "status" ? 503 : 200,
          }),
        }),
      ]),
    );
    expect(JSON.stringify(evidence)).not.toContain("BODY_CANARY");
    expect(error).toMatchObject({ code: "deployment.failed", outcome: "safe" });
  },
);

it("retains nested dispatch causes without leaking the full health URL or credentials", async () => {
  const error = await failedLoop(async () => {
    throw new Error(
      "owned dispatch connection failed https://candidate.internal/health",
      {
        cause: Object.assign(
          new Error(
            "owned nested TLS failure Authorization: Bearer TOKEN_CANARY",
          ),
          { code: "ECONNRESET" },
        ),
      },
    );
  });
  const evidence = projectPrivateError(error).evidence;
  const text = JSON.stringify(evidence);
  expect(text).toContain("owned dispatch connection failed");
  expect(text).toContain("owned nested TLS failure");
  expect(text).toContain("ECONNRESET");
  expect(text).not.toMatch(/TOKEN_CANARY|https:\/\/candidate.internal\/health/);
  expect(evidence.nodes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        fields: expect.objectContaining({ phase: "health.dispatch" }),
      }),
    ]),
  );
});

it("retains primary HTTP rejection beside cleanup failure", async () => {
  const error = await failedLoop(
    async () =>
      new Response(
        new ReadableStream({
          cancel() {
            throw new Error("owned health cancellation failed");
          },
        }),
        { status: 503 },
      ),
  );
  const text = JSON.stringify(projectPrivateError(error).evidence);
  expect(text).toContain("Candidate health returned HTTP 503");
  expect(text).toContain("owned health cancellation failed");
  expect(text).toContain("health.cleanup");
});

it("distinguishes attempt timeout, owned overall deadline and deliberate caller cancellation", async () => {
  const error = await failedLoop(async () => new Promise<Response>(() => {}));
  const text = JSON.stringify(projectPrivateError(error).evidence);
  expect(text).toContain("health.attempt_timeout");
  expect(text).toContain("health.overall_deadline");
  expect(text).toContain("late-response cleanup is unobserved");
  const cancelled = await failedLoop(
    async () => new Response(null, { status: 503 }),
    new Error("owned human stop"),
  );
  const cancellation = JSON.stringify(projectPrivateError(cancelled).evidence);
  expect(cancellation).toContain("health.cancellation");
  expect(cancellation).toContain("owned human stop");
  expect(cancellation).not.toContain("health.overall_deadline");
});

it("hands the production phase's actual overall timer reason to health and settles it", async () => {
  vi.useFakeTimers();
  const health = new CloudflareCandidateHealth(
    { get: () => ({ fetch: async () => new Response(null, { status: 503 }) }) },
    runtime,
  );
  const phase = productionHealthPhase(
    { verifiedCandidate: async () => "exact-B" },
    health,
    runtime,
  );
  const result = phase
    .execute({
      deploymentId: "owned-deployment",
      projectId: "owned-project",
      checkpointId: "owned-checkpoint",
    })
    .catch((error) => error);
  await vi.advanceTimersByTimeAsync(runtime.healthTimeoutMs);
  const error = await result;
  expect(JSON.stringify(projectPrivateError(error).evidence)).toContain(
    "health.overall_deadline",
  );
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps bounded first/final probe evidence and one actual terminal capture for a failed loop", async () => {
  const events: Record<string, unknown>[] = [];
  const sink = {
    log: (event: Record<string, unknown>) => events.push(event),
    info: (event: Record<string, unknown>) => events.push(event),
    warn: (event: Record<string, unknown>) => events.push(event),
    error: (event: Record<string, unknown>) => events.push(event),
  };
  const fetch = vi
    .fn(async () => new Response(null, { status: 503 }))
    .mockImplementationOnce(async () => new Response("wrong type"));
  const error = await failedLoop(fetch);
  expect(events).toHaveLength(0);
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: "test",
      release: "fixture",
      trace_id: crypto.randomUUID(),
    },
    {},
    sink,
  );
  telemetry.capture(error);
  telemetry.capture(error);
  expect(
    events.filter((event) => event.event === "platform.error"),
  ).toHaveLength(1);
  const text = JSON.stringify(events[0]?.["exception.evidence"]);
  expect(text).toContain("health.content_type");
  expect(text).toContain("Candidate health returned HTTP 503");
  expect(getDiagnosticContext(error)?.attempt).toBe(fetch.mock.calls.length);
  expect(projectPrivateError(error).evidence.nodes.length).toBeLessThan(20);
});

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
