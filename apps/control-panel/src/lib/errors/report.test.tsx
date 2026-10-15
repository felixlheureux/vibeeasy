import type { Envelope } from "@sentry/react";
import { QueryObserver } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorBoundary } from "react-error-boundary";
import { describe, expect, it, vi } from "vitest";
import { ZodError, z } from "zod";
import { createDashboardQueryClient } from "@/app/app";
import {
  ApiFailure,
  ContractFailure,
  getJson,
  HttpFailure,
  MutationOutcomeUnknown,
  NetworkFailure,
  postJson,
  RequestCancelled,
} from "@/lib/api/client";
import { initializeBrowserReporting, reportUnexpectedError } from "./report";
import * as adapter from "./sentry";

vi.mock("@/lib/env", () => ({
  browserConfig: {
    inactiveRetentionMs: 30000,
    productStaleMs: 1000,
    transientRetryCount: 2,
  },
  browserSentryConfig: {
    dsn: "https://public@o1.ingest.sentry.io/3",
    release: "a".repeat(40),
    environment: "development",
  },
}));

it("uses the actual SDK once, keeps expected failures quiet, and excludes private context", async () => {
  const envelopes: Envelope[] = [];
  const create = adapter.createBrowserDefectReporter;
  const native = create(
    {
      dsn: "https://public@o1.ingest.sentry.io/3",
      release: "a".repeat(40),
      environment: "development",
    },
    location.origin,
    () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  );
  const setup = vi
    .spyOn(adapter, "createBrowserDefectReporter")
    .mockReturnValue(native);
  initializeBrowserReporting();
  initializeBrowserReporting();
  expect(setup).toHaveBeenCalledTimes(1);
  for (const error of [
    new HttpFailure(401),
    new NetworkFailure(),
    new MutationOutcomeUnknown(),
    new RequestCancelled(),
    new ZodError([]),
    new DOMException("private", "AbortError"),
    new ApiFailure({
      type: "https://vibeeasy.dev/problems/auth.required",
      status: 401,
      code: "auth.required",
      title: "private",
      detail: "private",
      retry: "after_user_action",
    }),
  ])
    reportUnexpectedError(error, { boundary: "route" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(0);
  const secrets = [
    "cookie-fixture",
    "password-fixture",
    "search-fixture",
    "https://preview.invalid/?token=preview-fixture",
    "customer-source-fixture",
  ];
  const error = Object.assign(
    new TypeError(
      "Project list rendering failed password=password-fixture cookie=cookie-fixture https://preview.invalid/?token=preview-fixture",
    ),
    {
      source: secrets,
      form: secrets,
      cause: new Error("Row identity missing token=cause-token-fixture"),
    },
  );
  error.stack = `TypeError: ${error.message}\n    at privateFunction (${location.origin}/assets/index-test.js:12:9)\n    at ${secrets[3]}:1:2`;
  document.cookie = "test=cookie-fixture";
  history.replaceState({}, "", "/?search=search-fixture");
  const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
  console.info(secrets.join(" "));
  consoleInfo.mockRestore();
  reportUnexpectedError(error, { boundary: "route" });
  reportUnexpectedError(error, { boundary: "app" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(1);
  const body = JSON.stringify(envelopes);
  for (const secret of secrets) expect(body).not.toContain(secret);
  expect(body).toContain("privateFunction");
  expect(body).toContain("Row identity missing");
  expect(body).not.toContain("cause-token-fixture");
  const event = envelopes[0]?.[1][0]?.[1];
  expect(event).toMatchObject({
    release: "a".repeat(40),
    environment: "development",
    tags: { service: "control-panel", boundary: "route" },
    exception: {
      values: [
        expect.objectContaining({
          type: "Error",
          value: "Row identity missing token=[REDACTED]",
        }),
        {
          type: "TypeError",
          value:
            "Project list rendering failed password=[REDACTED] cookie=[REDACTED] https://preview.invalid",
          stacktrace: {
            frames: [
              {
                filename: `${location.origin}/assets/index-test.js`,
                lineno: 12,
                colno: 9,
              },
            ],
          },
        },
      ],
    },
  });
  expect(event).toHaveProperty("user", { geo: {} });
  expect(body).toContain('"infer_ip":"never"');
  for (const key of [
    "request",
    "breadcrumbs",
    "extra",
    "contexts",
    "transaction",
  ])
    expect(event).not.toHaveProperty(key);
  const other = new RangeError("Project pagination cursor index exceeded");
  reportUnexpectedError(other, { boundary: "app" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(2);
  expect(JSON.stringify(envelopes[1])).toContain(
    "Project pagination cursor index exceeded",
  );
  expect(JSON.stringify(envelopes)).not.toContain(
    "Unexpected control-panel defect",
  );
  expect(error.message).toContain("password-fixture");
  expect(error.cause.message).toContain("cause-token-fixture");
  expect(error).not.toHaveProperty("__sentry_captured__");
  history.replaceState({}, "", "/");
  document.cookie = "test=; Max-Age=0";

  const client = createDashboardQueryClient();
  const fetch = vi.fn(
    async () =>
      new Response('{"body":"response-canary",', {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Request-Id": "req_contract",
          "Operation-Id": "11111111-1111-4111-8111-111111111111",
        },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  const options = {
    queryKey: ["contract-fixture"],
    queryFn: () =>
      getJson("/api/identity", z.object({ authenticated: z.literal(true) })),
    retry: 2,
    retryDelay: 0,
    enabled: false,
  };
  const first = new QueryObserver(client, options),
    second = new QueryObserver(client, options);
  const unsubscribe = first.subscribe(() => {}),
    unsubscribeSecond = second.subscribe(() => {});
  await client
    .fetchQuery(options)
    .catch((error) => reportUnexpectedError(error, { boundary: "route" }));
  await native.flush(2000);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(envelopes).toHaveLength(3);
  expect(client.getQueryState(options.queryKey)?.status).toBe("error");
  const queryEvent = envelopes[2]?.[1][0]?.[1];
  expect(queryEvent).toMatchObject({
    tags: {
      boundary: "query",
      api_stage: "response.decode",
      api_status: "503",
      request_id: "req_contract",
    },
  });
  expect(JSON.stringify(queryEvent)).toContain(
    "Response JSON could not be decoded",
  );
  expect(JSON.stringify(queryEvent)).not.toContain("response-canary");
  unsubscribe();
  unsubscribeSecond();

  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ name: 123, private: "output-value-canary" }),
    ),
  );
  const mutation = client.getMutationCache().build(client, {
    mutationFn: () =>
      postJson(
        "/api/projects",
        {},
        z.object({}),
        z.object({ name: z.string() }),
      ),
  });
  await mutation.execute(undefined).catch(() => {});
  await native.flush(2000);
  expect(envelopes).toHaveLength(4);
  const mutationEvent = envelopes[3]?.[1][0]?.[1];
  expect(mutationEvent).toMatchObject({
    tags: { boundary: "mutation", api_stage: "response.schema" },
  });
  expect(JSON.stringify(mutationEvent)).toContain("invalid_type at name");
  expect(JSON.stringify(mutationEvent)).toContain(
    "Inspect current state before retrying",
  );
  expect(JSON.stringify(mutationEvent)).not.toContain("output-value-canary");

  // Removed work cannot report against a later account, even if it settles late.
  let rejectOld: ((error: Error) => void) | undefined;
  const old = client.getMutationCache().build(client, {
    mutationFn: () =>
      new Promise((_, reject) => {
        rejectOld = reject;
      }),
  });
  const oldResult = old.execute(undefined).catch(() => {});
  await vi.waitFor(() => expect(rejectOld).toBeTypeOf("function"));
  client.getMutationCache().clear();
  rejectOld?.(new ContractFailure());
  await oldResult;
  for (const expected of [
    new NetworkFailure(new TypeError("offline-canary")),
    new RequestCancelled(),
    new ZodError([]),
    new MutationOutcomeUnknown(new NetworkFailure()),
  ])
    await client
      .fetchQuery({
        queryKey: ["expected", expected.constructor.name],
        queryFn: () => {
          throw expected;
        },
        retry: false,
      })
      .catch(() => {});
  const server = new ApiFailure({
    type: "about:blank",
    status: 503,
    code: "internal.unexpected",
    title: "Server occurrence",
    detail: "Inspect state",
    retry: "inspect_first",
    error_id: "server-occurrence",
  });
  await client
    .fetchQuery({
      queryKey: ["server"],
      queryFn: () => {
        throw server;
      },
      retry: false,
    })
    .catch(() => {});
  // Account scope changes suppress even an entry not yet removed by teardown.
  client.setQueryData(["identity"], { accountScope: "a" });
  let rejectScoped: ((error: Error) => void) | undefined;
  const scoped = client.getMutationCache().build(client, {
    mutationFn: () =>
      new Promise((_, reject) => {
        rejectScoped = reject;
      }),
  });
  const scopedResult = scoped.execute(undefined).catch(() => {});
  await vi.waitFor(() => expect(rejectScoped).toBeTypeOf("function"));
  client.setQueryData(["identity"], { accountScope: "b" });
  rejectScoped?.(new ContractFailure());
  await scopedResult;
  await client
    .fetchQuery({
      queryKey: ["private", "a", "fixture"],
      queryFn: () => {
        throw new ContractFailure();
      },
      retry: false,
    })
    .catch(() => {});
  await native.flush(2000);
  expect(envelopes).toHaveLength(4);
  client.clear();
  vi.unstubAllGlobals();
  setup.mockRestore();
});

describe("reporting failure", () => {
  it("preserves boundary fallback and user recovery when transport rejects", async () => {
    const native = adapter.createBrowserDefectReporter(
      {
        dsn: "https://public@o1.ingest.sentry.io/3",
        release: "a".repeat(40),
        environment: "development",
      },
      location.origin,
      () => ({
        send: async () => {
          throw new Error("blocked");
        },
        flush: async () => false,
      }),
    );
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let broken = true;
    function Defect() {
      if (broken) throw new Error("private");
      return <p>Recovered</p>;
    }
    render(
      <ErrorBoundary
        onError={(error) => native.report(error, { boundary: "app" })}
        fallbackRender={({ resetErrorBoundary }) => (
          <button
            type="button"
            onClick={() => {
              broken = false;
              resetErrorBoundary();
            }}
          >
            Try again
          </button>
        )}
      >
        <Defect />
      </ErrorBoundary>,
    );
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeTruthy();
    await native.flush(2000);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Recovered")).toBeTruthy();
    consoleError.mockRestore();
  });
});

function fixtureReporter(
  send?: (envelope: Envelope) => Promise<{ statusCode: number }>,
) {
  const envelopes: Envelope[] = [];
  const native = adapter.createBrowserDefectReporter(
    {
      dsn: "https://public@o1.ingest.sentry.io/3",
      release: "a".repeat(40),
      environment: "development",
    },
    location.origin,
    () => ({
      send:
        send ??
        (async (envelope) => {
          envelopes.push(envelope);
          return { statusCode: 200 };
        }),
      flush: async () => true,
    }),
  );
  return { native, envelopes };
}

it("retains same-type causes and ordered aggregate edges through the real SDK", async () => {
  const { native, envelopes } = fixtureReporter();
  const root = new AggregateError(
    [
      new TypeError("Menu state detached", {
        cause: new TypeError("Menu owner missing"),
      }),
      new TypeError("Route state detached"),
    ],
    "Dashboard recovery failed",
    { cause: new Error("Reset rejected") },
  );
  native.report(root, { boundary: "route" });
  await native.flush(2000);
  const event = envelopes[0]?.[1][0]?.[1];
  expect(event).toMatchObject({
    exception: {
      values: [
        {
          value: "Route state detached",
          mechanism: { source: "errors[1]", exception_id: 4, parent_id: 0 },
        },
        {
          value: "Menu owner missing",
          mechanism: { source: "cause", exception_id: 3, parent_id: 2 },
        },
        {
          value: "Menu state detached",
          mechanism: { source: "errors[0]", exception_id: 2, parent_id: 0 },
        },
        {
          value: "Reset rejected",
          mechanism: { source: "cause", exception_id: 1, parent_id: 0 },
        },
        {
          type: "AggregateError",
          value: "Dashboard recovery failed",
          mechanism: { exception_id: 0, is_exception_group: true },
        },
      ],
    },
  });
  expect(root.errors).toHaveLength(2);
  expect(root).not.toHaveProperty("__sentry_captured__");
});

it("bounds deep, wide, cyclic and Unicode evidence before SDK traversal and excludes hostile getters", async () => {
  const { native, envelopes } = fixtureReporter();
  const cycle = new Error("Cycle owner");
  cycle.cause = cycle;
  let deep = new Error("Deepest");
  for (let i = 0; i < 20; i++) deep = new Error(`Cause ${i}`, { cause: deep });
  const getter = vi.fn(() => {
    throw new Error("getter executed");
  });
  const hostile = new Error("Descriptor retained");
  Object.defineProperty(hostile, "cause", { get: getter });
  for (const error of [
    cycle,
    deep,
    new AggregateError(
      Array.from({ length: 1000 }, () => deep),
      "Wide",
    ),
    hostile,
    new Error(`Unicode ${"🔒".repeat(20000)} token=tail-canary`),
  ])
    native.report(error, { boundary: "app" });
  await native.flush(2000);
  expect(envelopes).toHaveLength(5);
  expect(getter).not.toHaveBeenCalled();
  const body = JSON.stringify(envelopes);
  expect(body).toContain("shared_or_cycle");
  expect(body).toContain("depth_limit");
  expect(body).toContain("aggregate_limit");
  expect(body).toContain("text_truncated");
  expect(body).not.toContain("tail-canary");
  for (const envelope of envelopes)
    expect(
      new TextEncoder().encode(JSON.stringify(envelope)).length,
    ).toBeLessThan(65536);
});

it("keeps useful text beside credentials and strips foreign, invalid and capability stack frames", async () => {
  const { native, envelopes } = fixtureReporter();
  const error = Object.assign(
    new Error(
      "Renderer refused password=quoted-canary token=token-canary https://user:uri-canary@preview.invalid/bootstrap/path-canary?signature=signed-canary#hash-canary\nAuthorization: Bearer auth-canary\nCookie: session=cookie-canary; second=second-canary",
    ),
    {
      form: "form-canary",
      request: { body: "body-canary" },
      source: "source-canary",
      user: "user-canary",
    },
  );
  error.name = "DashboardStateError";
  error.stack = `${error.name}: ${error.message}\n    at renderRow (${location.origin}/assets/index-test.js:12:9)\n    at customer (https://preview.invalid/assets/customer.js:1:2)\n    at query (${location.origin}/assets/index-test.js?token=frame-canary:1:2)\n    at foreign (https://foreign.invalid/assets/index-test.js:1:2)\n    at invalid (not-a-url:1:2)`;
  native.report(error, { boundary: "app" });
  await native.flush(2000);
  const body = JSON.stringify(envelopes);
  expect(body).toContain("Renderer refused");
  expect(body).toContain("DashboardStateError");
  expect(body).toContain("renderRow");
  expect(body).not.toMatch(
    /(?:quoted|token|uri|path|signed|hash|auth|cookie|second|form|body|source|user|frame)-canary/,
  );
  expect(body).not.toMatch(/customer.js|foreign.invalid|not-a-url/);
});

it("isolates a new account event while the previous capture is still pending", async () => {
  const envelopes: Envelope[] = [];
  let releaseOld!: () => void;
  const oldDelivery = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  const { native } = fixtureReporter(async (envelope) => {
    envelopes.push(envelope);
    if (envelopes.length === 1) await oldDelivery;
    return { statusCode: 200 };
  });
  native.report(
    Object.assign(new Error("Old route failed"), {
      user: "old-account-canary",
      project: "old-project-canary",
    }),
    { boundary: "route" },
  );
  native.report(new Error("New app failed"), { boundary: "app" });
  releaseOld();
  await native.flush(2000);
  expect(envelopes).toHaveLength(2);
  expect(JSON.stringify(envelopes)).not.toMatch(
    /old-account-canary|old-project-canary/,
  );
  expect(envelopes[1]?.[1][0]?.[1]).toMatchObject({
    tags: { boundary: "app" },
    user: { geo: {} },
  });
});

it("contains initialization and synchronous capture failures at the sole reporting owner", async () => {
  for (const phase of ["initialize", "capture"] as const) {
    vi.resetModules();
    const capture = vi.fn(() => {
      throw new Error("capture unavailable");
    });
    const initialize = vi.fn(() => {
      if (phase === "initialize") throw new Error("initialize unavailable");
      return { report: capture, flush: async () => false };
    });
    vi.doMock("./sentry", () => ({ createBrowserDefectReporter: initialize }));
    try {
      const owner = await import("./report");
      expect(() => owner.initializeBrowserReporting()).not.toThrow();
      owner.initializeBrowserReporting();
      expect(initialize).toHaveBeenCalledTimes(1);
      expect(() =>
        owner.reportUnexpectedError(new Error("Original defect"), {
          boundary: "app",
        }),
      ).not.toThrow();
      expect(capture).toHaveBeenCalledTimes(phase === "capture" ? 1 : 0);
    } finally {
      vi.doUnmock("./sentry");
      vi.resetModules();
    }
  }
});

it("bounds the total emitted event while preserving causal text and originating artifact identity", async () => {
  const { native, envelopes } = fixtureReporter();
  const debugIds: Record<string, string> = {};
  let index = 0;
  function defect(cause?: Error): Error {
    const filename = `${location.origin}/assets/${"a".repeat(470)}-${index++}.js`;
    const stack = `Error: fixture\n    at ${"f".repeat(250)} (${filename}:12:9)`;
    debugIds[stack] = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const error = new Error(`Useful ${"m".repeat(480)}`, { cause });
    error.name = `Dashboard${"T".repeat(115)}`;
    error.stack = stack;
    return error;
  }
  const children = Array.from({ length: 8 }, () => {
    let child = defect();
    for (let depth = 0; depth < 3; depth++) child = defect(child);
    return child;
  });
  const root = Object.assign(defect(), { errors: children });
  const previous = Object.getOwnPropertyDescriptor(
    globalThis,
    "_sentryDebugIds",
  );
  Object.defineProperty(globalThis, "_sentryDebugIds", {
    configurable: true,
    value: debugIds,
  });
  try {
    native.report(root, { boundary: "app" });
    await native.flush(2000);
    const event = envelopes[0]?.[1][0]?.[1];
    expect(
      new TextEncoder().encode(JSON.stringify(event)).length,
    ).toBeLessThanOrEqual(65536);
    expect(event).toMatchObject({ tags: { diagnostic_incomplete: "true" } });
    expect(JSON.stringify(event)).toContain("Useful");
    expect(JSON.stringify(event)).toContain("node_limit");
    expect(event).toMatchObject({
      debug_meta: {
        images: [
          expect.objectContaining({
            debug_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          }),
        ],
      },
    });
    expect(root.errors).toHaveLength(8);
  } finally {
    if (previous)
      Object.defineProperty(globalThis, "_sentryDebugIds", previous);
    else Reflect.deleteProperty(globalThis, "_sentryDebugIds");
  }
});
