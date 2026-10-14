import type { CloudflareOptions, ErrorEvent } from "@sentry/cloudflare";
import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "./errors.js";
import { createMcpToolRunner } from "./mcp/runner.js";
import { Telemetry } from "./observability.js";
import { platformDefectCapture, platformDefectEvent } from "./sentry.js";

const dsn = "https://key@o1.ingest.sentry.io/1";
function fixture(
  fail = false,
  operationId = "operation-1",
  projectId?: string,
) {
  const envelopes: unknown[] = [];
  const pending: Promise<unknown>[] = [];
  const context = {
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  const transport: CloudflareOptions["transport"] = () => ({
    send: async (envelope) => {
      envelopes.push(envelope);
      if (fail) throw new Error("transport unavailable");
      return { statusCode: 200 };
    },
    flush: async () => true,
  });
  const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const capture = platformDefectCapture(
    {
      SENTRY_PLATFORM_DSN: dsn,
      VIBEEASY_ENVIRONMENT: "development",
      VIBEEASY_RELEASE: "a".repeat(40),
    },
    context,
    transport,
    (fields) => sink.warn(fields),
  );
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: "development",
      release: "a".repeat(40),
      trace_id: "trace-1",
    },
    {
      operation_id: operationId,
      ...(projectId ? { project_id: projectId } : {}),
    },
    sink,
    undefined,
    capture,
  );
  return {
    telemetry,
    sink,
    envelopes,
    settle: async () => {
      await Promise.all(pending);
    },
  };
}
describe("Platform Sentry defect owner", () => {
  it("450-A/E correlates actual MCP text with one SDK envelope when console fails, across bounded cyclic evidence and independent invocations", async () => {
    const original = new VibeEasyError("workspace.unavailable", {
      cause: new Error(`filesystem refused token=canary ${"x".repeat(20_000)}`),
      diagnostic: { phase: "native.read" },
    });
    (original.cause as Error).cause = original;
    const ids: string[] = [];
    for (let invocation = 0; invocation < 2; invocation++) {
      const f = fixture();
      f.sink.error.mockImplementation(() => {
        throw Error("console failed");
      });
      const run = createMcpToolRunner(new Set(["workspace:read"]), f.telemetry);
      const fail = async () => {
        throw original;
      };
      const first = await run("workspace:read", fail);
      const second = await run("workspace:read", fail);
      expect(first).toEqual(second);
      expect(first).toMatchObject({ isError: true });
      const content = first.content[0];
      if (content?.type !== "text") throw Error("Missing MCP error text");
      const body = JSON.parse(content.text);
      const id = body.error_id;
      expect(id).toEqual(expect.any(String));
      ids.push(id);
      expect(body).toMatchObject({
        code: "workspace.unavailable",
        retry: "backoff",
      });
      expect(content.text).toContain("filesystem refused");
      expect(content.text).not.toContain("canary");
      expect(f.telemetry.captureReceipt(original)).toMatchObject({
        error_id: id,
        console: "sink_failed",
      });
      await f.settle();
      expect(f.sink.error).toHaveBeenCalledOnce();
      expect(f.envelopes).toHaveLength(1);
      const serialized = JSON.stringify(f.envelopes);
      expect(serialized).toContain(id);
      expect(serialized).toContain("filesystem refused");
      expect(serialized).toContain('"diagnostic_incomplete":"true"');
      expect(serialized).not.toContain("canary");
      // Sentry's SDK event identity is separate from the occurrence correlation tag.
      const envelope = f.envelopes[0] as [
        { event_id: string },
        Array<[unknown, { tags: Record<string, string> }]>,
      ];
      expect(envelope[0].event_id).toMatch(/^[0-9a-f]{32}$/);
      expect(envelope[1][0]?.[1].tags.error_id).toBe(id);
    }
    expect(ids[1]).not.toBe(ids[0]);
  });

  it("isolates correlation and delivery for concurrent captures", async () => {
    const first = fixture(false, "operation-first", "prj_first");
    const second = fixture(false, "operation-second", "prj_second");
    const firstId = first.telemetry.capture(new Error("first"));
    const secondId = second.telemetry.capture(new Error("second"));
    await Promise.all([first.settle(), second.settle()]);
    expect(first.envelopes).toHaveLength(1);
    expect(second.envelopes).toHaveLength(1);
    expect(JSON.stringify(first.envelopes)).toContain(firstId);
    expect(JSON.stringify(first.envelopes)).not.toContain(secondId);
    expect(JSON.stringify(second.envelopes)).toContain(secondId);
    expect(JSON.stringify(second.envelopes)).not.toContain(firstId);
    expect(JSON.stringify(first.envelopes)).toContain("operation-first");
    expect(JSON.stringify(first.envelopes)).toContain("prj_first");
    expect(JSON.stringify(first.envelopes)).not.toMatch(
      /operation-second|prj_second/,
    );
    expect(JSON.stringify(second.envelopes)).toContain("operation-second");
    expect(JSON.stringify(second.envelopes)).toContain("prj_second");
    expect(JSON.stringify(second.envelopes)).not.toMatch(
      /operation-first|prj_first/,
    );
  });
  it("captures one reportable original across child/wrapper boundaries, without unsafe exception data", async () => {
    const f = fixture();
    const error = new Error("Connection refused password=private-password", {
      cause: new TypeError("postgres://user:secret@host/db"),
    });
    error.stack =
      "Error: password=private-password\n    at handler (index.js:12:4)\n    at customer (/workspace/project/customer.js:1:2)";
    const id = f.telemetry.capture(error);
    expect(
      f.telemetry.child({ project_id: "prj_example" }).capture(error),
    ).toBe(id);
    expect(
      f.telemetry.capture(
        new VibeEasyError("internal.unexpected", { cause: error }),
      ),
    ).toBe(id);
    await f.settle();
    expect(f.envelopes).toHaveLength(1);
    const serialized = JSON.stringify(f.envelopes);
    for (const value of [
      "private-password",
      "user:secret@",
      "/workspace/project",
      '"request":',
      '"ip_address":',
    ])
      expect(serialized).not.toContain(value);
    expect(serialized).toContain("Connection refused password=[REDACTED]");
    expect(serialized).toContain("postgres://user:[REDACTED]@host/db");
    expect(serialized).toContain("handler");
    expect(serialized).toContain(id);
    expect(serialized).toContain('"filename":"index.js"');
    expect(serialized).toContain(`"release":"${"a".repeat(40)}"`);
    expect(serialized).toContain('"environment":"development"');
    expect(serialized).toContain('"operation_id":"operation-1"');
    expect(f.sink.error).toHaveBeenCalledOnce();
  });
  it("keeps expected outcomes quiet and transport failure independent of capture/product identity", async () => {
    const f = fixture(true);
    expect(
      f.telemetry.capture(new VibeEasyError("request.validation_failed")),
    ).toBeUndefined();
    await f.settle();
    expect(f.envelopes).toHaveLength(0);
    const id = f.telemetry.capture(new Error("defect"));
    expect(id).toBeTruthy();
    await f.settle();
    expect(f.envelopes).toHaveLength(1);
    expect(f.sink.error).toHaveBeenCalledOnce();
    expect(f.sink.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "telemetry.delivery_failed",
        sink: "sentry",
        error_id: id,
      }),
    );
  });
  it("drops SDK/request extras, locals, source context and arbitrary tags", () => {
    const event = platformDefectEvent({
      type: undefined,
      release: "release",
      request: { headers: { Cookie: "secret-cookie" }, data: "secret-body" },
      user: {
        email: "private-email",
        ip_address: "198.51.100.1",
        geo: { city: "private-city" },
      },
      sdk: { settings: { infer_ip: "auto" } },
      extra: { password: "secret-password" },
      tags: { source: "private-source", error_id: "error-1" },
      exception: {
        values: [
          {
            value: "Database connection refused password=private-password",
            stacktrace: {
              frames: [
                {
                  filename: "index.js",
                  lineno: 2,
                  vars: { token: "private-token" },
                  context_line: "customer-source",
                },
              ],
            },
          },
        ],
      },
    } as ErrorEvent);
    expect(JSON.stringify(event)).not.toMatch(
      /secret-cookie|secret-body|private-email|198\.51\.100\.1|private-city|secret-password|private-source|private-token|private-password|customer-source/,
    );
    expect(event?.exception?.values?.[0]?.value).toContain(
      "Database connection refused",
    );
    expect(event.tags).toEqual({ error_id: "error-1" });
    expect(event.user).toEqual({ geo: {} });
    expect(event.sdk?.settings?.infer_ip).toBe("never");
  });
});

describe("444 actual SDK exception graph — platform", () => {
  function sdk(transportFailure?: "send" | "flush" | "factory") {
    const envelopes: unknown[] = [];
    const pending: Promise<unknown>[] = [];
    const fallback = vi.fn();
    const capture = platformDefectCapture(
      {
        SENTRY_PLATFORM_DSN: "https://key@o1.ingest.sentry.io/1",
        VIBEEASY_RELEASE: "a".repeat(40),
        VIBEEASY_ENVIRONMENT: "test",
      },
      {
        waitUntil(work) {
          pending.push(work);
        },
      },
      () => {
        if (transportFailure === "factory")
          throw new Error("SDK construction refused");
        return {
          send: async (envelope) => {
            envelopes.push(envelope);
            if (transportFailure === "send")
              throw new Error("Delivery refused password=delivery-canary");
            return { statusCode: 200 };
          },
          flush: async () => {
            if (transportFailure === "flush") throw new Error("Flush refused");
            return true;
          },
        };
      },
      fallback,
    );
    return {
      capture,
      fallback,
      settle: async () => {
        await Promise.all(pending);
      },
      events: () =>
        envelopes.map(
          (envelope) =>
            (
              (envelope as unknown[])[1] as [{ type: string }, ErrorEvent][]
            ).find((item) => item[0].type === "event")?.[1],
        ),
    };
  }
  function error(message: string, cause?: Error) {
    const value = new Error(message, cause ? { cause } : undefined);
    value.name = "ProviderConnectionError";
    value.stack = `ProviderConnectionError: ${message}\n at recover (index.js:12:4)\n at customer (/workspace/project/customer.js:1:2)`;
    return value;
  }
  it("444-A/E retains distinct reasons and repeated-type cause order without occurrence fingerprints", async () => {
    const f = sdk();
    for (const reason of [
      "Archive checksum mismatch",
      "Database connection refused",
      "Archive checksum mismatch",
    ])
      f.capture(
        error(
          "Restore failed",
          error("Provider request failed", error(reason)),
        ),
        {
          error_id: crypto.randomUUID(),
          origin_error_id: "origin-1",
          phase: "source.restore",
        },
      );
    await f.settle();
    const events = f.events();
    expect(events).toHaveLength(3);
    expect(events[0]?.exception?.values?.map((node) => node.value)).toEqual([
      "Archive checksum mismatch",
      "Provider request failed",
      "Restore failed",
    ]);
    expect(events[1]?.exception?.values?.[0]?.value).toBe(
      "Database connection refused",
    );
    expect(events[2]?.exception).toEqual(events[0]?.exception);
    expect(events[0]?.tags?.error_id).not.toBe(events[2]?.tags?.error_id);
    expect(events[0]?.tags).toMatchObject({
      phase: "source.restore",
      origin_error_id: "origin-1",
    });
    for (const event of events) {
      expect(event?.sdk?.settings?.infer_ip).toBe("never");
      expect(event?.user).toEqual({ geo: {} });
      expect(event?.fingerprint).toBeUndefined();
      expect(
        event?.exception?.values?.every(
          (node) => node.type === "ProviderConnectionError",
        ),
      ).toBe(true);
      expect(event?.exception?.values?.[0]?.mechanism).toMatchObject({
        source: "cause",
        parent_id: 1,
        exception_id: 2,
      });
      expect(
        event?.exception?.values?.at(-1)?.stacktrace?.frames?.[0],
      ).toMatchObject({
        filename: "index.js",
        function: "recover",
        lineno: 12,
        colno: 4,
      });
    }
  });
  it("444-B retains all bounded aggregate children and labels omitted evidence with valid parent identities", async () => {
    const f = sdk();
    f.capture(
      new AggregateError(
        [error("Cleanup refused"), error("Observation refused")],
        "Settlement failed",
        { cause: error("Original native refusal") },
      ),
      {},
    );
    f.capture(
      new AggregateError(
        Array.from({ length: 20 }, (_, index) => error(`Failure ${index}`)),
        "Many failures",
      ),
      {},
    );
    await f.settle();
    const first = f.events()[0];
    expect(first?.exception?.values?.map((node) => node.value)).toEqual([
      "Observation refused",
      "Cleanup refused",
      "Original native refusal",
      "Settlement failed",
    ]);
    const root = first?.exception?.values?.at(-1);
    expect(root?.mechanism).toMatchObject({
      is_exception_group: true,
      exception_id: 0,
    });
    for (const child of first?.exception?.values?.slice(0, -1) ?? [])
      expect(child.mechanism?.parent_id).toBe(0);
    expect(
      first?.exception?.values
        ?.slice(0, 2)
        .map((node) => node.mechanism?.source),
    ).toEqual(["errors[1]", "errors[0]"]);
    const second = f.events()[1];
    expect(second?.exception?.values?.length).toBeLessThanOrEqual(32);
    expect(JSON.stringify(second)).toMatch(
      /aggregate_limit|diagnostic_graph_incomplete/,
    );
    const ids = second?.exception?.values?.map(
      (node) => node.mechanism?.exception_id,
    );
    for (const child of second?.exception?.values?.slice(0, -1) ?? [])
      expect(ids).toContain(child.mechanism?.parent_id);
  });
  it("444-F bounds and redacts every node while excluding adjacent request/payload fields", async () => {
    const f = sdk();
    const root = error(
      "Backup denied password=password-canary",
      error(
        "Signature expired https://storage.invalid/object?token=signed-canary",
      ),
    );
    Object.assign(root, {
      body: "customer-source-canary",
      headers: { authorization: "Bearer header-canary" },
      stdout: "output-canary",
    });
    f.capture(root, {
      error_id: "occurrence-1",
      body: "body-canary",
      source: "source-canary",
      SENTRY_AUTH_TOKEN: "tooling-canary",
    });
    await f.settle();
    const serialized = JSON.stringify(f.events());
    expect(serialized).toContain("Backup denied");
    expect(serialized).toContain("Signature expired");
    expect(serialized).toContain("[REDACTED]");
    expect(serialized).not.toMatch(
      /password-canary|signed-canary|header-canary|customer-source-canary|output-canary|body-canary|source-canary|tooling-canary|Unexpected .* defect/,
    );
    const huge = sdk();
    huge.capture(
      new AggregateError(
        Array.from({ length: 50 }, () =>
          error(`Diagnostic reason ${"測試".repeat(20_000)}`),
        ),
        "bounded failure",
      ),
      {},
    );
    await huge.settle();
    expect(
      new TextEncoder().encode(JSON.stringify(huge.events())).length,
    ).toBeLessThan(65_536);
  });
  it.each(["send", "flush", "factory"] as const)(
    "444-G contains %s failure in one independent fallback",
    async (failure) => {
      const f = sdk(failure);
      const original = error("Product operation refused");
      expect(() =>
        f.capture(original, { error_id: "occurrence-1" }),
      ).not.toThrow();
      await f.settle();
      expect(original.message).toBe("Product operation refused");
      expect(f.fallback).toHaveBeenCalledOnce();
      expect(f.fallback).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "telemetry.delivery_failed",
          error_id: "occurrence-1",
          sink: "sentry",
        }),
      );
      expect(f.events()).toHaveLength(failure === "factory" ? 0 : 1);
    },
  );
  it("444-G retains deferred send under the invocation lifetime and contains a rejecting fallback", async () => {
    const pending: Promise<unknown>[] = [];
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    let completed = false;
    const capture = platformDefectCapture(
      { SENTRY_PLATFORM_DSN: "https://key@o1.ingest.sentry.io/1" },
      {
        waitUntil(work) {
          pending.push(work);
        },
      },
      () => ({
        send: async () => {
          await delivery;
          completed = true;
          throw new Error("delivery refused");
        },
        flush: async () => true,
      }),
      () => {
        throw new Error("fallback refused");
      },
    );
    capture(error("Original failure"), {});
    expect(pending).toHaveLength(1);
    expect(completed).toBe(false);
    release();
    await Promise.all(pending);
    expect(completed).toBe(true);
  });
});

it("444-D exercises operator policy independently of public retry through Telemetry", async () => {
  const f = fixture();
  for (const code of [
    "request.validation_failed",
    "auth.required",
    "project.not_found",
    "execution.failed",
  ] as const)
    expect(f.telemetry.capture(new VibeEasyError(code))).toBeUndefined();
  const blocker = new VibeEasyError("workspace.source_continuity_unknown", {
    cause: new Error("Newer writer position uncovered"),
  });
  const causes = [
    blocker,
    new VibeEasyError("workspace.recovery_required", {
      cause: new Error("Native writer barrier unproved"),
    }),
    new VibeEasyError("deployment.execution_unavailable", {
      cause: new Error("Provider ingress connection refused"),
    }),
    Object.assign(new Error("Database socket refused"), {
      code: "D1_ERROR",
      status: 503,
      requestId: "provider-request-1",
    }),
  ];
  for (const cause of causes) {
    const id = f.telemetry.capture(cause);
    expect(f.telemetry.child({ project_id: "prj_owned" }).capture(cause)).toBe(
      id,
    );
  }
  const application = new VibeEasyError("workspace.unavailable", {
    cause: new Error("Development process exited"),
    diagnostic: {
      startup_failure_reason: "SyntaxError: Unexpected identifier",
      phase: "startup.readiness",
    },
  });
  expect(f.telemetry.capture(application)).toBeDefined();
  await f.settle();
  expect(f.envelopes).toHaveLength(4);
  const serialized = JSON.stringify(f.envelopes);
  for (const reason of [
    "Newer writer position uncovered",
    "Native writer barrier unproved",
    "Provider ingress connection refused",
    "Database socket refused",
  ])
    expect(serialized).toContain(reason);
  expect(serialized).not.toContain("Development process exited");
  expect(serialized).toContain('"node_0_code":"D1_ERROR"');
  expect(serialized).toContain('"node_0_status":503');
  expect(serialized).toContain("provider-request-1");
  expect(serialized).toContain('"level":"warning"');
  expect(blocker.definition.retry).toBe("inspect_first");
  expect(blocker.definition.reporting).toBe("expected");
  expect(f.sink.warn).toHaveBeenCalledWith(
    expect.objectContaining({
      "exception.message": "The workspace is temporarily unavailable.",
    }),
  );
});
