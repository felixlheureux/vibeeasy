import { describe, expect, it, vi } from "vitest";
import { requestTelemetry } from "../src/observability.js";

function sink() {
  return { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

describe("platform observability", () => {
  it("propagates correlation through nested calls and keeps an operation across attempts", async () => {
    const output = sink();
    const first = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "test", VIBEEASY_RELEASE: "abc123" },
      "req_first",
      "logical-operation",
      output,
    );
    await first
      .child({ actor_id: "usr_123" })
      .child({ app_id: "app_123" })
      .span("workspace.ensure", async () => {});
    const second = first.retry("req_second");
    second.info("workspace.ready");
    const span = output.log.mock.calls[0]?.[0];
    const retry = output.log.mock.calls[1]?.[0];
    expect(span).toMatchObject({
      level: "info",
      event: "workspace.ensure",
      service: "platform",
      environment: "test",
      release: "abc123",
      request_id: "req_first",
      operation_id: "logical-operation",
      actor_id: "usr_123",
      app_id: "app_123",
      attempt: 1,
      outcome: "succeeded",
      duration_ms: expect.any(Number),
    });
    expect(retry).toMatchObject({
      request_id: "req_second",
      operation_id: "logical-operation",
      attempt: 2,
    });
    expect(retry.trace_id).not.toBe(span.trace_id);
  });

  it("emits only allowlisted structured fields through console methods", () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_1", "operation", output);
    telemetry.info("workspace.exec", {
      executable: "pnpm",
      exit_code: 0,
      stdout: "customer source",
      stderr: "provider token",
      source: "customer code",
      authorization: "Bearer secret",
      cookie: "session=secret",
      body: "private prompt",
    } as never);
    expect(output.log).toHaveBeenCalledTimes(1);
    const value = output.log.mock.calls[0]?.[0];
    expect(value).toMatchObject({
      event: "workspace.exec",
      executable: "pnpm",
      exit_code: 0,
    });
    expect(JSON.stringify(value)).not.toMatch(
      /customer source|provider token|customer code|Bearer secret|session=secret|private prompt/,
    );
    expect(output.warn).not.toHaveBeenCalled();
    expect(output.error).not.toHaveBeenCalled();
  });

  it("uses the Worker console object by default", () => {
    const logged = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      requestTelemetry(undefined, "req_1", "operation").info("workspace.ready");
      expect(logged).toHaveBeenCalledWith(
        expect.objectContaining({
          level: "info",
          event: "workspace.ready",
          service: "platform",
        }),
      );
      expect(logged.mock.calls[0]).toHaveLength(1);
    } finally {
      logged.mockRestore();
    }
  });

  it("captures a propagated defect once without serializing its cause", async () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_1", "operation", output);
    const error = new Error("secret in exception");
    try {
      await telemetry.span("workspace.ensure", () => Promise.reject(error));
    } catch (caught) {
      const id = telemetry.capture(caught);
      expect(telemetry.child({ app_id: "app_123" }).capture(caught)).toBe(id);
    }
    expect(output.warn).toHaveBeenCalledTimes(1);
    expect(output.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(output.error.mock.calls)).not.toContain(
      "secret in exception",
    );
  });

  it("keeps customer output outside platform telemetry", () => {
    const output = sink();
    requestTelemetry(undefined, "req_1", "operation", output).info(
      "workspace.exec",
      {
        executable: "node",
        stdout: "customer log",
        browser_console: "customer log",
      } as never,
    );
    expect(JSON.stringify(output.log.mock.calls)).not.toContain("customer log");
  });
});
