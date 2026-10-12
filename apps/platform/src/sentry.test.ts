import type { CloudflareOptions, ErrorEvent } from "@sentry/cloudflare";
import { describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "./errors.js";
import { Telemetry } from "./observability.js";
import { platformDefectCapture, platformDefectEvent } from "./sentry.js";

const dsn = "https://key@o1.ingest.sentry.io/1";
function fixture(fail = false) {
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
  const capture = platformDefectCapture(
    {
      SENTRY_PLATFORM_DSN: dsn,
      VIBEEASY_ENVIRONMENT: "development",
      VIBEEASY_RELEASE: "a".repeat(40),
    },
    context,
    transport,
  );
  const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: "development",
      release: "a".repeat(40),
      trace_id: "trace-1",
    },
    { operation_id: "operation-1" },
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
  it("isolates correlation and delivery for concurrent captures", async () => {
    const first = fixture();
    const second = fixture();
    const firstId = first.telemetry.capture(new Error("first"));
    const secondId = second.telemetry.capture(new Error("second"));
    await Promise.all([first.settle(), second.settle()]);
    expect(first.envelopes).toHaveLength(1);
    expect(second.envelopes).toHaveLength(1);
    expect(JSON.stringify(first.envelopes)).toContain(firstId);
    expect(JSON.stringify(first.envelopes)).not.toContain(secondId);
    expect(JSON.stringify(second.envelopes)).toContain(secondId);
    expect(JSON.stringify(second.envelopes)).not.toContain(firstId);
  });
  it("captures one reportable original across child/wrapper boundaries, without unsafe exception data", async () => {
    const f = fixture();
    const error = new Error(
      "password=private-password SELECT customer-source provider-body",
      { cause: new TypeError("postgres://user:secret@host/db") },
    );
    error.stack =
      "Error: private-password\n    at handler (index.js:12:4)\n    at customer (/workspace/project/customer.js:1:2)";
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
      "customer-source",
      "provider-body",
      "postgres://",
      "/workspace/project",
      '"request":',
      '"user":',
    ])
      expect(serialized).not.toContain(value);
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
  });
  it("drops SDK/request extras, locals, source context and arbitrary tags", () => {
    const event = platformDefectEvent({
      type: undefined,
      release: "release",
      request: { headers: { Cookie: "secret-cookie" }, data: "secret-body" },
      user: { email: "private-email" },
      extra: { password: "secret-password" },
      tags: { source: "private-source", error_id: "error-1" },
      exception: {
        values: [
          {
            value: "private-sql",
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
    expect(JSON.stringify(event)).not.toMatch(/secret|private|customer-source/);
    expect(event.tags).toEqual({ error_id: "error-1" });
  });
});
