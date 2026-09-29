import { describe, expect, it, vi } from "vitest";
import { buildDiagnosticReport } from "../../../scripts/diagnose/model.js";
import {
  enrichError,
  mcpToolError,
  normalizeError,
  restError,
  VibeEasyError,
} from "./errors.js";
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
      .child({ project_id: "prj_123" })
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
      project_id: "prj_123",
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

  it("captures a propagated defect once with its native exception", async () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_1", "operation", output);
    const error = new Error("secret in exception");
    try {
      await telemetry.span("workspace.ensure", () => Promise.reject(error));
    } catch (caught) {
      const id = telemetry.capture(caught);
      expect(telemetry.child({ project_id: "prj_123" }).capture(caught)).toBe(
        id,
      );
    }
    expect(output.warn).toHaveBeenCalledTimes(1);
    expect(output.error).toHaveBeenCalledTimes(1);
    expect(output.error.mock.calls[0]?.[0]).toMatchObject({
      "exception.message": "secret in exception",
      exception: expect.any(Error),
    });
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

  it("captures reportable failures once with safe exception diagnostics and enriched provider context", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "test", VIBEEASY_RELEASE: "rel_1" },
      "req_reportable",
      "op_reportable",
      output,
    ).child({ project_id: "prj_789" });

    const rawError = new Error("Database timeout after 5000ms");
    enrichError(rawError, {
      provider: "neon",
      provider_operation: "pool.connect",
      phase: "db_connect",
      attempt: 1,
    });

    const errorId = telemetry.capture(rawError);
    expect(errorId).toBeDefined();

    // Calling capture again with same error does not duplicate platform.error
    const secondId = telemetry.capture(rawError);
    expect(secondId).toBe(errorId);

    expect(output.error).toHaveBeenCalledTimes(1);
    const eventPayload = output.error.mock.calls[0]?.[0];
    expect(eventPayload).toMatchObject({
      level: "error",
      event: "platform.error",
      error_id: errorId,
      error_code: "internal.unexpected",
      service: "platform",
      request_id: "req_reportable",
      operation_id: "op_reportable",
      project_id: "prj_789",
      provider: "neon",
      provider_operation: "pool.connect",
      phase: "db_connect",
      attempt: 1,
      "exception.type": "Error",
      "exception.message": "Database timeout after 5000ms",
      "exception.stacktrace": expect.any(String),
    });
  });

  it("emits bounded Sandbox ensure diagnostics without dropping the defect event", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "development" },
      "req_ensure",
      "op_ensure",
      output,
    );
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("test_provider_failure"),
    });
    enrichError(error, {
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
      phase: "workspace_ensure.container_admission",
      attempt: 4,
      provider_failure_kind: "not_started",
      sandbox_reason: "container_starting",
      retry_after_ms: 250,
      remaining_ms: 0,
      phase_duration_ms: 30_000,
    });
    telemetry.capture(error);
    expect(output.error).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "platform.error",
        provider_failure_kind: "not_started",
        sandbox_reason: "container_starting",
        phase: "workspace_ensure.container_admission",
      }),
    );
  });

  it("does not give expected/domain errors an ID without an occurrence", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_expected",
      "op_expected",
      output,
    );

    const expectedErr = new VibeEasyError("auth.required");
    const errorId = telemetry.capture(expectedErr);

    expect(errorId).toBeUndefined();
    // expected error must not emit defect event platform.error
    expect(output.error).not.toHaveBeenCalled();
  });

  it("normalizing before capture reuses same errorId and emits platform.error once", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_norm",
      "op_norm",
      output,
    );

    const underlying = new Error("Underlying network crash");
    enrichError(underlying, {
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
    });

    const normalized = normalizeError(underlying);

    const firstId = telemetry.capture(underlying);
    const secondId = telemetry.capture(normalized);

    expect(firstId).toBe(secondId);
    expect(output.error).toHaveBeenCalledTimes(1);
    const eventPayload = output.error.mock.calls[0]?.[0];
    expect(eventPayload).toMatchObject({
      error_id: firstId,
      error_code: "internal.unexpected",
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
      "exception.type": "Error",
      "exception.message": "Underlying network crash",
    });
  });

  it("returns no ID and permits retry if the sink fails", () => {
    const throwingSink = {
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn().mockImplementation(() => {
        throw new Error("Disk full in sink");
      }),
    };
    const prodTelemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "production" },
      "req_prod_err",
      "op_prod_err",
      throwingSink,
    );

    const error = new Error("Real application failure");
    let returnedId: string | undefined;
    expect(() => {
      returnedId = prodTelemetry.capture(error);
    }).not.toThrow();

    expect(returnedId).toBeUndefined();
    throwingSink.error.mockImplementation(() => {});
    const retryId = prodTelemetry.capture(error);
    expect(retryId).toBeDefined();
    expect(prodTelemetry.capture(error)).toBe(retryId);
    expect(throwingSink.error).toHaveBeenCalledTimes(2);
  });

  it("omits malformed diagnostic material without losing the exception", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      { VIBEEASY_ENVIRONMENT: "production" },
      "req_fallback",
      "op_fallback",
      output,
    );
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("test_provider_failure"),
    });
    error.diagnostic = { provider: "bad provider token=secret" } as never;
    const id = telemetry.capture(error);
    expect(id).toBeDefined();
    expect(output.error).toHaveBeenCalledTimes(1);
    const event = output.error.mock.calls[0]?.[0];
    expect(event).toMatchObject({
      event: "platform.error",
      error_id: id,
      error_code: "workspace.unavailable",
      operation_id: "op_fallback",
    });
    expect(JSON.stringify(event)).not.toContain("bad provider token=secret");
    expect(
      buildDiagnosticReport({ kind: "error_id", value: id as string }, [event])
        .found,
    ).toBe(true);
    expect(telemetry.capture(error)).toBe(id);
    expect(output.error).toHaveBeenCalledTimes(1);
  });

  it("never lets diagnostic context replace the generated ID or canonical code", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_authority",
      "op_authority",
      output,
    );
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error("test_provider_failure"),
    });
    error.diagnostic = {
      provider: "cloudflare",
      error_id: "forged_id",
      error_code: "internal.unexpected",
    } as never;
    const id = telemetry.capture(error);
    expect(id).toBeDefined();
    expect(output.error.mock.calls[0]?.[0]).toMatchObject({
      error_id: id,
      error_code: "workspace.unavailable",
    });
    expect(JSON.stringify(output.error.mock.calls[0]?.[0])).not.toContain(
      "forged_id",
    );
  });

  it("retains a bounded provider cause through a semantic wrapper", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_cause",
      "op_cause",
      output,
    );
    const provider = Object.assign(
      new Error("Container unavailable token=credential"),
      {
        name: "ContainerUnavailableError",
        credential: "must never appear",
      },
    );
    const wrapped = new VibeEasyError("workspace.unavailable", {
      cause: provider,
    });
    enrichError(wrapped, {
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
    });
    const id = telemetry.capture(wrapped);
    expect(id).toBeDefined();
    const record = output.error.mock.calls[0]?.[0];
    expect(record).toMatchObject({
      "exception.type": "VibeEasyError",
      "exception.cause_type": "ContainerUnavailableError",
      provider: "cloudflare",
    });
    expect(JSON.stringify(record)).not.toContain("credential");
  });

  it("keeps nested native causes and useful provider text while redacting credentials", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_nested",
      "op_nested",
      output,
    );
    const sha = "a".repeat(40);
    const root = new TypeError(
      `SELECT * FROM projects at /workspace/project; commit ${sha}; Authorization: Bearer credential123`,
    );
    const provider = new Error("GitHub request req/odd-value failed", {
      cause: root,
    });
    const wrapped = new VibeEasyError("source.unavailable", {
      cause: provider,
    });
    enrichError(wrapped, {
      provider: "github new/value",
      phase: "source.read",
    });

    const id = telemetry.capture(wrapped);
    const record = output.error.mock.calls[0]?.[0];
    expect(id).toBeDefined();
    expect(record.provider).toBe("github new/value");
    expect(record["exception.root_cause_type"]).toBe("TypeError");
    expect(record["exception.root_cause_message"]).toContain(sha);
    expect(record["exception.root_cause_message"]).toContain(
      "SELECT * FROM projects",
    );
    expect(record["exception.root_cause_message"]).not.toContain(
      "credential123",
    );
    expect(record.exception.cause.cause).toBeInstanceOf(Error);
    expect(record.exception.cause.cause.stack).toContain("/workspace/project");
    expect(JSON.stringify(record)).not.toContain("credential123");
  });

  it("keeps an exception when a diagnostic getter fails", () => {
    const output = sink();
    const telemetry = requestTelemetry(undefined, "req_odd", "op_odd", output);
    const error = new Error("real provider failure");
    const context = {
      provider: "cloudflare",
      get phase(): string {
        throw new Error("bad diagnostic getter");
      },
    };
    enrichError(error, context);
    expect(telemetry.capture(error)).toBeDefined();
    expect(output.error.mock.calls[0]?.[0]).toMatchObject({
      provider: "cloudflare",
      "exception.message": "real provider failure",
    });
  });

  it("captures circular cause chains without losing the error event", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_cycle",
      "op_cycle",
      output,
    );
    const first = new Error("first failure");
    const second = new Error("second failure", { cause: first });
    first.cause = second;
    expect(telemetry.capture(first)).toBeDefined();
    expect(output.error.mock.calls[0]?.[0]).toMatchObject({
      "exception.message": "first failure",
      "exception.cause_message": "second failure",
    });
  });

  it("captures a handled provider failure at WARN despite expected public reporting", () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_handled",
      "op_handled",
      output,
    );
    const error = new VibeEasyError("provider.rate_limited", {
      cause: new Error("upstream rate limit"),
    });
    const id = telemetry.capture(error);
    expect(id).toBeDefined();
    expect(output.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        level: "warn",
        error_code: "provider.rate_limited",
        "exception.cause_message": "upstream rate limit",
      }),
    );
    expect(output.error).not.toHaveBeenCalled();
  });

  it("keeps private provider evidence out of REST and MCP responses", async () => {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_public",
      "op_public",
      output,
    );
    const error = new VibeEasyError("workspace.unavailable", {
      cause: new Error(
        "Sandbox failed at /workspace/project; token=private-value",
      ),
    });
    const id = telemetry.capture(error);
    expect(id).toBeDefined();
    expect(
      output.error.mock.calls[0]?.[0]["exception.cause_message"],
    ).toContain("/workspace/project");
    const rest = await restError(error, id).text();
    const mcp = JSON.stringify(mcpToolError(error, id));
    for (const publicBody of [rest, mcp]) {
      expect(publicBody).toContain("workspace.unavailable");
      expect(publicBody).not.toContain("Sandbox failed");
      expect(publicBody).not.toContain("/workspace/project");
      expect(publicBody).not.toContain("private-value");
    }
    expect(JSON.stringify(output.error.mock.calls)).not.toContain(
      "private-value",
    );
  });
});
