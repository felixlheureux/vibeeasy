import { describe, expect, it, vi } from "vitest";
import { requestTelemetry } from "./observability.js";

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

  it("enforces event-specific required fields and throws deterministically in test/dev", () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_1", "operation", output);

    // Missing required field (executable on workspace.exec)
    expect(() =>
      (telemetry as unknown as { info: (e: string, f?: unknown) => void }).info(
        "workspace.exec",
        {},
      ),
    ).toThrow(/executable/);

    // Misspelled/unknown event
    expect(() =>
      (telemetry as unknown as { info: (e: string, f?: unknown) => void }).info(
        "unknown.event",
        {},
      ),
    ).toThrow(/Unknown telemetry event/);

    // Unrelated allowed field attached to the wrong event
    expect(() =>
      (telemetry as unknown as { info: (e: string, f?: unknown) => void }).info(
        "workspace.ready",
        { executable: "pnpm" },
      ),
    ).toThrow(/unrecognized_keys/);

    // Unallowlisted fields (customer source / tokens)
    expect(() =>
      telemetry.info("workspace.exec", {
        executable: "pnpm",
        stdout: "customer source",
      } as never),
    ).toThrow(/unrecognized_keys/);

    // Invalid context
    expect(() =>
      telemetry.child({
        unrecognized: "bad_context",
      } as never),
    ).toThrow(/Invalid telemetry context/);
  });

  it("handles production invalid telemetry safely without throwing and without leaking rejected values", () => {
    const output = sink();
    const prodTelemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "production", VIBEEASY_RELEASE: "release_1" },
      "req_prod",
      "operation_prod",
      output,
    );

    // Should not throw on unallowlisted fields
    expect(() => {
      prodTelemetry.info("workspace.exec", {
        executable: "pnpm",
        exit_code: 0,
        stdout: "customer source code",
        stderr: "provider secret token",
        authorization: "Bearer secret-token",
        cookie: "session=sensitive",
        body: "private prompt",
      } as never);
    }).not.toThrow();

    expect(output.log).not.toHaveBeenCalled();
    expect(output.warn).toHaveBeenCalledTimes(1);

    const warnCall = output.warn.mock.calls[0]?.[0];
    expect(warnCall).toMatchObject({
      level: "warn",
      event: "telemetry.invalid",
      service: "platform",
      environment: "production",
      release: "release_1",
      request_id: "req_prod",
      invalid_event: "workspace.exec",
      reason: "invalid_payload",
    });

    const serialized = JSON.stringify(output.warn.mock.calls);
    expect(serialized).not.toMatch(
      /customer source code|provider secret token|Bearer secret-token|session=sensitive|private prompt/,
    );

    // Should not throw on unknown event in production
    expect(() => {
      (
        prodTelemetry as unknown as { info: (e: string, f?: unknown) => void }
      ).info("misspelled.event", { secret_payload: "leak-attempt" });
    }).not.toThrow();
    expect(serialized).not.toContain("leak-attempt");

    // Should not throw on invalid context in production
    expect(() => {
      prodTelemetry.child({ secret_field: "hidden" } as never);
    }).not.toThrow();
    expect(serialized).not.toContain("hidden");
  });

  it("safely handles throwing sinks in production", () => {
    const throwingSink = {
      log: vi.fn().mockImplementation(() => {
        throw new Error("sink disk full");
      }),
      warn: vi.fn().mockImplementation(() => {
        throw new Error("sink network failure");
      }),
      error: vi.fn(),
    };
    const prodTelemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "production" },
      "req_prod",
      "operation_prod",
      throwingSink,
    );

    expect(() => {
      prodTelemetry.info("workspace.ready");
    }).not.toThrow();
  });

  it("emits only valid allowlisted structured fields for valid events", () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_1", "operation", output);
    telemetry.info("workspace.exec", {
      executable: "pnpm",
      exit_code: 0,
      outcome: "succeeded",
      duration_ms: 120,
    });
    expect(output.log).toHaveBeenCalledTimes(1);
    const value = output.log.mock.calls[0]?.[0];
    expect(value).toMatchObject({
      level: "info",
      event: "workspace.exec",
      service: "platform",
      environment: "local",
      request_id: "req_1",
      operation_id: "operation",
      attempt: 1,
      executable: "pnpm",
      exit_code: 0,
      outcome: "succeeded",
      duration_ms: 120,
    });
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

  it("span preserves the original application error on failure", async () => {
    const output = sink();
    const telemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "production" },
      "req_1",
      "operation",
      output,
    );
    const originalError = new Error("application failure message");

    await expect(
      telemetry.span("workspace.ensure", () => Promise.reject(originalError)),
    ).rejects.toThrow("application failure message");

    expect(output.warn).toHaveBeenCalledTimes(1);
    const entry = output.warn.mock.calls[0]?.[0];
    expect(entry).toMatchObject({
      event: "workspace.ensure",
      outcome: "failed",
      error_code: "internal.unexpected",
    });
  });
});
