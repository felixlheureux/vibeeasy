import {
  newId,
  productionApplicationUrl,
  productionCandidateScriptName,
  productionRouteKey,
} from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import dispatch from "../src/index.js";

const project = newId("project"),
  deployment = newId("deployment");
const metadata = {
  version: "1",
  project,
  deployment,
  script: productionCandidateScriptName(project, deployment),
  fingerprint: "a".repeat(64),
  generation: "1",
};
const url = `${productionApplicationUrl(project, "apps.vibeeasy.dev")}/a?b=1`;
const setup = () => {
  const fetch = vi.fn(
    async (request: Request) =>
      new Response(`${request.method} ${new URL(request.url).pathname}`),
  );
  const get = vi.fn(() => ({ fetch }));
  const read = vi.fn(
    async (_key: string): Promise<string | null> => JSON.stringify(metadata),
  );
  return {
    fetch,
    get,
    read,
    env: {
      APPS_DOMAIN: "apps.vibeeasy.dev",
      DISPATCHER: { get },
      PRODUCTION_ROUTES: { get: read },
    },
  };
};
it("reads KV with the canonical cache policy on every request and forwards to its exact candidate without control-plane bindings", async () => {
  const f = setup();
  expect(
    await (
      await dispatch.fetch(new Request(url, { method: "POST" }), f.env)
    ).text(),
  ).toBe("POST /a");
  expect(f.read).toHaveBeenCalledWith(productionRouteKey(project), {
    type: "text",
    cacheTtl: 30,
  });
  expect(f.get).toHaveBeenCalledWith(metadata.script);
  const next = newId("deployment");
  f.read.mockResolvedValue(
    JSON.stringify({
      ...metadata,
      deployment: next,
      script: productionCandidateScriptName(project, next),
      generation: "2",
    }),
  );
  await dispatch.fetch(new Request(url), f.env);
  expect(f.get).toHaveBeenLastCalledWith(
    productionCandidateScriptName(project, next),
  );
  expect(f.read).toHaveBeenCalledTimes(2);
});
it.each([
  "api.apps.vibeeasy.dev",
  `${project}.vibeeasy.dev`,
  `${project}.apps.vibeeasy.dev`,
  `prj-${project.slice(4)}.preview.vibeeasy.dev`,
  `sub.prj-${project.slice(4)}.apps.vibeeasy.dev`,
])("rejects %s without reading storage", async (host) => {
  const f = setup();
  expect(
    (await dispatch.fetch(new Request(`https://${host}/`), f.env)).status,
  ).toBe(404);
  expect(f.read).not.toHaveBeenCalled();
});
it.each([
  "missing",
  "wrong_project",
  "wrong_script",
  "malformed",
  "storage_unavailable",
  "candidate_missing",
])("%s fails closed without a candidate fallback", async (kind) => {
  const f = setup();
  if (kind === "missing") f.read.mockResolvedValue(null);
  else if (kind === "wrong_project")
    f.read.mockResolvedValue(
      JSON.stringify({ ...metadata, project: newId("project") }),
    );
  else if (kind === "wrong_script")
    f.read.mockResolvedValue(JSON.stringify({ ...metadata, script: "latest" }));
  else if (kind === "malformed")
    f.read.mockResolvedValue(JSON.stringify({ ...metadata, generation: "01" }));
  else if (kind === "storage_unavailable")
    f.read.mockRejectedValue(new Error("untrusted storage data"));
  else f.fetch.mockRejectedValue(new Error("untrusted customer data"));
  const result = await dispatch.fetch(new Request(url), f.env);
  expect(result.status).toBe(kind === "missing" ? 404 : 502);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.text()).not.toContain("untrusted");
  expect(f.get).toHaveBeenCalledTimes(kind === "candidate_missing" ? 1 : 0);
});

it("captures original provider cause and matching public references at the one-read owner", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const f = setup();
  const original = Object.assign(
    new TypeError(
      "KV route lookup rejected token=provider-token-canary https://private.invalid/?signed=canary",
      {
        cause: Object.assign(new Error("Distinct storage connection reset"), {
          code: "ECONNRESET",
        }),
      },
    ),
    { code: 10060, status: 503, requestId: "1234567890abcdef-IAD" },
  );
  f.read.mockRejectedValue(original);
  const result = await dispatch.fetch(
    new Request(url, {
      headers: {
        Cookie: "customer-cookie-canary",
        Authorization: "Bearer customer-token-canary",
      },
    }),
    f.env,
  );
  expect(result.status).toBe(502);
  expect(await result.text()).toBe("Application unavailable");
  expect(f.read).toHaveBeenCalledOnce();
  expect(f.get).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledOnce();
  const event = log.mock.calls[0]?.[0];
  expect(event).toMatchObject({
    event: "production_route_unavailable",
    service: "dispatch",
    phase: "route.read",
    project_id: project,
    request_id: result.headers.get("Request-Id"),
    error_id: result.headers.get("Error-Id"),
    exception: {
      nodes: [
        {
          type: "TypeError",
          message: expect.stringContaining("KV route lookup rejected"),
          code: 10060,
          status: 503,
          provider_request_id: "1234567890abcdef-IAD",
          stack: expect.stringContaining("index.test.ts"),
        },
        {
          type: "Error",
          message: "Distinct storage connection reset",
          code: "ECONNRESET",
          relation: "cause",
          parent: 0,
        },
      ],
    },
  });
  expect(result.headers.get("Request-Id")).toMatch(/^req_/);
  expect(result.headers.get("Error-Id")).toMatch(/^[0-9a-f-]{36}$/);
  const output = JSON.stringify(event);
  expect(output).not.toMatch(
    /provider-token-canary|private.invalid|signed=canary|customer-cookie-canary|customer-token-canary/,
  );
  expect(output).not.toContain(new URL(url).pathname + new URL(url).search);
});

it.each(["json", "cross-project", "candidate"])(
  "keeps %s route rejection owned without leaking malformed data",
  async (kind) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const f = setup();
    f.read.mockResolvedValue(
      kind === "json"
        ? '{"private":"source-canary",'
        : JSON.stringify({
            ...metadata,
            ...(kind === "cross-project"
              ? { project: newId("project") }
              : { script: "source-canary" }),
          }),
    );
    const result = await dispatch.fetch(new Request(url), f.env);
    expect(result.status).toBe(502);
    expect(f.read).toHaveBeenCalledOnce();
    expect(f.get).not.toHaveBeenCalled();
    expect(log.mock.calls[0]?.[0]).toMatchObject({
      phase: "route.validate",
      exception: {
        category: "owned_route_validation",
        reason:
          kind === "json"
            ? "Stored route JSON is invalid"
            : "Stored route failed the canonical Project/candidate contract",
        detail_omitted: "untrusted_route_value_and_decoder_excerpt",
      },
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("source-canary");
  },
);

it("distinguishes trusted candidate lookup from uncertain customer/runtime invocation and ignores its fields", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const lookup = setup();
  lookup.get.mockImplementation(() => {
    throw new Error("Exact candidate missing from namespace");
  });
  const absent = await dispatch.fetch(new Request(url), lookup.env);
  expect(absent.status).toBe(502);
  expect(log.mock.calls[0]?.[0]).toMatchObject({
    phase: "candidate.lookup",
    deployment_id: deployment,
    exception: {
      nodes: [{ message: "Exact candidate missing from namespace" }],
    },
  });
  expect(lookup.read).toHaveBeenCalledOnce();
  expect(lookup.get).toHaveBeenCalledOnce();
  expect(lookup.fetch).not.toHaveBeenCalled();
  const execution = setup();
  const getter = vi.fn(() => "source-cookie-secret-canary");
  const untrusted = new Error(
    "customer source-canary authorization: Bearer customer-secret-canary",
  );
  Object.defineProperty(untrusted, "message", { get: getter });
  Object.defineProperty(untrusted, "stack", { get: getter });
  execution.fetch.mockRejectedValue(untrusted);
  const response = await dispatch.fetch(new Request(url), execution.env);
  expect(response.status).toBe(502);
  expect(log.mock.calls[1]?.[0]).toMatchObject({
    phase: "candidate.fetch",
    exception: {
      category: "dispatch_or_customer_execution",
      detail_omitted: "untrusted_customer_exception",
      reason: expect.stringContaining("origin requires inspection"),
    },
  });
  expect(getter).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls[1])).not.toContain("canary");
  expect(execution.read).toHaveBeenCalledOnce();
  expect(execution.get).toHaveBeenCalledOnce();
  expect(execution.fetch).toHaveBeenCalledOnce();
});

it.each([404, 500, 503])(
  "passes customer HTTP %s through exactly without platform noise",
  async (status) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const f = setup();
    const response = new Response("customer response", {
      status,
      headers: { "Set-Cookie": "local-account=private", "X-App": "unchanged" },
    });
    f.fetch.mockResolvedValue(response);
    expect(await dispatch.fetch(new Request(url), f.env)).toBe(response);
    expect(log).not.toHaveBeenCalled();
    expect(f.read).toHaveBeenCalledOnce();
  },
);

it("does not read or wrap a successful application stream and keeps expected absence quiet", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const f = setup();
  const pull = vi.fn(
    (controller: ReadableStreamDefaultController<Uint8Array>) =>
      controller.enqueue(new TextEncoder().encode("chunk")),
  );
  const body = new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 });
  const response = new Response(body);
  f.fetch.mockResolvedValue(response);
  const result = await dispatch.fetch(new Request(url), f.env);
  expect(result).toBe(response);
  expect(pull).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
  const reader = result.body?.getReader();
  expect(new TextDecoder().decode((await reader?.read())?.value)).toBe("chunk");
  await reader?.cancel();
  reader?.releaseLock();
  f.read.mockResolvedValue(null);
  expect((await dispatch.fetch(new Request(url), f.env)).status).toBe(404);
  expect(
    (
      await dispatch.fetch(
        new Request("https://invalid.invalid/private?secret=canary"),
        f.env,
      )
    ).status,
  ).toBe(404);
  expect(log).not.toHaveBeenCalled();
  expect(f.read).toHaveBeenCalledTimes(2);
});

it("returns the same safe unavailable response if its only log sink throws", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {
    throw new Error("log sink unavailable");
  });
  const f = setup();
  f.read.mockRejectedValue(new Error("KV unavailable"));
  const result = await dispatch.fetch(new Request(url), f.env);
  expect(result.status).toBe(502);
  expect(await result.text()).toBe("Application unavailable");
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(result.headers.get("Request-Id")).toMatch(/^req_/);
  expect(result.headers.has("Error-Id")).toBe(false);
  expect(f.read).toHaveBeenCalledOnce();
  expect(f.get).not.toHaveBeenCalled();
});

it("bounds pre-execution diagnostic graphs/text and never calls custom accessors", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const f = setup();
  const getter = vi.fn(() => "secret-canary");
  const child = new Error(`Useful provider explanation ${"😀".repeat(8192)}`);
  Object.defineProperty(child, "code", { get: getter });
  const error = new AggregateError(Array(20).fill(child), "Provider aggregate");
  f.read.mockRejectedValue(error);
  expect((await dispatch.fetch(new Request(url), f.env)).status).toBe(502);
  const event = log.mock.calls[0]?.[0];
  expect(event.exception.incomplete).toBe(true);
  expect(event.exception.nodes.length).toBeLessThanOrEqual(4);
  expect(new TextEncoder().encode(JSON.stringify(event)).length).toBeLessThan(
    8192,
  );
  expect(JSON.stringify(event)).toContain("Useful provider explanation");
  expect(getter).not.toHaveBeenCalled();
});

it("captures a missing hostname configuration before provider access", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const f = setup();
  Object.defineProperty(f.env, "APPS_DOMAIN", { value: undefined });
  expect((await dispatch.fetch(new Request(url), f.env)).status).toBe(502);
  expect(log.mock.calls[0]?.[0]).toMatchObject({
    phase: "hostname",
    exception: { nodes: [{ type: "TypeError" }] },
  });
  expect(f.read).not.toHaveBeenCalled();
  expect(f.get).not.toHaveBeenCalled();
});
