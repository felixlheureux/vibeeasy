import { describe, expect, it, vi } from "vitest";
import { buildDiagnosticReport } from "../../../scripts/diagnose/model.js";
import {
  renderJsonReport,
  renderPlainReport,
} from "../../../scripts/diagnose/render.js";
import {
  enrichError,
  mcpToolError,
  normalizeError,
  PRIVATE_ERROR_LIMITS,
  projectPrivateError,
  restError,
  VibeEasyError,
} from "./errors.js";
import { requestTelemetry, Telemetry } from "./observability.js";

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

  it("keeps identity and failed delivery status without repeating a failed sink", () => {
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

    expect(returnedId).toEqual(expect.any(String));
    expect(prodTelemetry.captureReceipt(error)?.console).toBe("sink_failed");
    throwingSink.error.mockImplementation(() => {});
    const retryId = prodTelemetry.capture(error);
    expect(retryId).toBe(returnedId);
    expect(prodTelemetry.captureReceipt(error)?.console).toBe("sink_failed");
    expect(prodTelemetry.capture(error)).toBe(retryId);
    expect(throwingSink.error).toHaveBeenCalledTimes(1);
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

  it("keeps private provider evidence out of REST and MCP while retaining the useful failure reason", async () => {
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
      expect(publicBody).toContain("Sandbox failed");
      expect(publicBody).not.toContain("/workspace/project");
      expect(publicBody).not.toContain("private-value");
    }
    expect(JSON.stringify(output.error.mock.calls)).not.toContain(
      "private-value",
    );
  });
});

describe("Task 442 private evidence", () => {
  function report(error: unknown) {
    const output = sink();
    const telemetry = requestTelemetry(
      undefined,
      "req_442",
      "op_442",
      output,
    ).child({ project_id: "prj_trusted" });
    const id = telemetry.capture(error);
    const record =
      output.error.mock.calls[0]?.[0] ?? output.warn.mock.calls[0]?.[0];
    const parsed = buildDiagnosticReport(
      { kind: "error_id", value: id ?? "missing" },
      [JSON.parse(JSON.stringify(record))],
    );
    return {
      record,
      parsed,
      text: renderPlainReport(parsed),
      json: renderJsonReport(parsed),
    };
  }

  it("442-A/H retains all four same-type causes through the actual emitted record and both renderers", () => {
    const root = enrichError(new Error("socket refused at provider"), {
      provider: "neon",
      provider_request_id: "provider_442",
      phase: "connect",
    });
    const third = new Error("query failed", { cause: root });
    const second = new Error("restore failed", { cause: third });
    const outer = enrichError(
      new Error("workspace failed", { cause: second }),
      { phase: "workspace.restore", project_id: "prj_nested" },
    );
    const before = [outer, second, third, root].map((e) => ({
      message: e.message,
      cause: e.cause,
      stack: e.stack,
    }));
    const { record, parsed, text, json } = report(outer);
    expect(record).toMatchObject({
      phase: "workspace.restore",
      provider: "neon",
      provider_request_id: "provider_442",
      project_id: "prj_trusted",
      "exception.root_cause_message": "socket refused at provider",
    });
    expect(
      record["exception.evidence"].nodes.map(
        (n: { message: string }) => n.message,
      ),
    ).toEqual(before.map((e) => e.message));
    expect(parsed.report?.error?.exception_evidence?.incomplete).toBe(false);
    expect(
      parsed.report?.error?.exception_evidence?.nodes[0]?.fields?.phase,
    ).toBe("workspace.restore");
    expect(
      parsed.report?.error?.exception_evidence?.nodes[3]?.fields,
    ).toMatchObject({
      phase: "connect",
      provider: "neon",
      provider_request_id: "provider_442",
    });
    for (const { message } of before) {
      expect(text).toContain(message);
      expect(json).toContain(message);
    }
    expect(text).toContain(
      "Cause #3 (parent #2): Error: socket refused at provider",
    );
    expect(
      [outer, second, third, root].map((e) => ({
        message: e.message,
        cause: e.cause,
        stack: e.stack,
      })),
    ).toEqual(before);
  });

  it("442-B retains aggregate edges, cause, distinct same-type children and shared/cyclic markers", () => {
    const child = new Error("first aggregate failure");
    const other = new Error("second aggregate failure");
    const aggregate = new AggregateError(
      [child, other, child],
      "parallel work failed",
      { cause: new Error("admission cause") },
    );
    other.cause = aggregate;
    const { record, text, json } = report(aggregate);
    const nodes = record["exception.evidence"].nodes;
    expect(nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          parent: 0,
          relation: "cause",
          message: "admission cause",
        }),
        expect.objectContaining({
          parent: 0,
          relation: "aggregate",
          index: 0,
          message: "first aggregate failure",
        }),
        expect.objectContaining({
          parent: 0,
          relation: "aggregate",
          index: 1,
          message: "second aggregate failure",
        }),
        expect.objectContaining({
          parent: 0,
          relation: "aggregate",
          index: 2,
          marker: "shared_or_cycle",
          ref: 2,
        }),
      ]),
    );
    expect(record["exception.root_cause_message"]).toBeUndefined();
    for (const output of [text, json]) {
      expect(output).toContain("admission cause");
      expect(output).toContain("second aggregate failure");
      expect(output).toContain("shared_or_cycle");
    }
    expect(text).toContain("Incomplete exception evidence");
  });

  it("442-C does not invoke provider getters/toJSON or dump payloads; preserves primitive operational fields", () => {
    const getter = vi.fn(() => {
      throw new Error("getter executed");
    });
    const provider = {
      name: "ProviderFailure",
      message: "socket permission denied",
      code: "EACCES",
      status: 503,
      errno: -13,
      syscall: "connect",
      requestId: "provider_442",
      response: { body: "opaque-private-body" },
      toJSON: getter,
    };
    Object.defineProperty(provider, "stack", { get: getter });
    Object.defineProperty(provider, "cause", { get: getter });
    const { record, text, json } = report(provider);
    expect(getter).not.toHaveBeenCalled();
    expect(record["exception.evidence"].nodes[0]).toMatchObject({
      message: "socket permission denied",
      fields: {
        code: "EACCES",
        status: 503,
        errno: -13,
        syscall: "connect",
        requestId: "provider_442",
      },
    });
    expect(record.exception.stack).toBeUndefined();
    expect(record["exception.evidence"].nodes[0].marker).toBe(
      "unsupported_accessor",
    );
    for (const error of [
      new ReferenceError("missing binding"),
      new EvalError("evaluation failed"),
      new URIError("invalid encoding"),
    ]) {
      expect(projectPrivateError(error).evidence.nodes[0]?.type).toBe(
        error.name,
      );
    }
    const native = new Error("original native failure");
    Object.defineProperty(native, "message", { get: getter });
    expect(projectPrivateError(native).evidence.incomplete).toBe(true);
    expect(getter).not.toHaveBeenCalled();
    for (const out of [text, json, JSON.stringify(record)]) {
      expect(out).toContain("EACCES");
      expect(out).not.toContain("opaque-private-body");
    }
  });

  it("442-D bounds depth, aggregate fanout, nodes, Unicode and escaped total bytes with explicit markers", () => {
    let deep: Error = new Error("deepest unretained");
    for (let i = 0; i < 100; i++)
      deep = new Error(`wrapper ${i}`, { cause: deep });
    const depth = projectPrivateError(deep).evidence;
    expect(depth.nodes).toHaveLength(PRIVATE_ERROR_LIMITS.depth + 1);
    expect(depth.nodes.at(-1)?.marker).toBe("depth_limit");
    const huge = new Error(
      `Useful provider reason ${"😀\u0000 ".repeat(100_000)}`,
    );
    const raw = new AggregateError(
      Array.from(
        { length: 1000 },
        () => new AggregateError([huge, deep, new Error("branch")], "nested"),
      ),
      "fanout",
    );
    const evidence = projectPrivateError(raw).evidence;
    expect(evidence.incomplete).toBe(true);
    expect(evidence.nodes.length).toBeLessThanOrEqual(
      PRIVATE_ERROR_LIMITS.nodes,
    );
    expect(evidence.nodes[0]?.marker).toBe("aggregate_limit");
    expect(evidence.nodes.some((n) => n.marker === "node_limit")).toBe(true);
    expect(
      new TextEncoder().encode(JSON.stringify(evidence)).byteLength,
    ).toBeLessThanOrEqual(PRIVATE_ERROR_LIMITS.totalBytes);
    for (const node of evidence.nodes)
      for (const value of [node.message, node.stack])
        if (value)
          expect(
            new TextEncoder().encode(JSON.stringify(value)).byteLength,
          ).toBeLessThanOrEqual(PRIVATE_ERROR_LIMITS.textBytes);
    expect(JSON.stringify(evidence)).toContain("Useful provider reason");
    const fields = Object.fromEntries(
      [
        "code",
        "status",
        "statusCode",
        "errno",
        "syscall",
        "requestId",
        "request_id",
        "provider_request_id",
        "operation",
        "phase",
      ].map((key) => [key, "a ".repeat(20_000)]),
    );
    const dense = (depth: number): Error =>
      Object.assign(
        new AggregateError(
          depth ? Array.from({ length: 8 }, () => dense(depth - 1)) : [],
          `useful reason ${"x ".repeat(20_000)}`,
        ),
        fields,
      );
    const denseEvidence = projectPrivateError(dense(2)).evidence;
    expect(denseEvidence.nodes).toHaveLength(PRIVATE_ERROR_LIMITS.nodes);
    expect(
      new TextEncoder().encode(JSON.stringify(denseEvidence)).byteLength,
    ).toBeLessThanOrEqual(PRIVATE_ERROR_LIMITS.totalBytes);
    const malformed = projectPrivateError({
      message: { opaque: "private" },
      status: Infinity,
      code: {},
      errors: {},
    }).evidence;
    expect(malformed.incomplete).toBe(true);
    expect(JSON.stringify(malformed)).not.toContain("private");
  });

  it("442-E redacts credentials in all sinks and CLI outputs while retaining reason/code/phase", () => {
    const canaries = [
      "bearer_canary",
      "YmFzaWNfY2FuYXJ5",
      "assignment_canary",
      "signed_canary",
      "private_key_canary",
    ];
    const error = enrichError(
      Object.assign(
        new Error(
          `disk unavailable; Bearer ${canaries[0]}; Basic ${canaries[1]}; token=${canaries[2]}; https://provider.test/path?X-Amz-Signature=${canaries[3]}&part=1; -----BEGIN PRIVATE KEY-----\n${canaries[4]}\n-----END PRIVATE KEY-----`,
        ),
        { code: "EIO" },
      ),
      { phase: "restore", provider_request_id: "token=context_canary" },
    );
    const { record, text, json } = report(error);
    for (const out of [JSON.stringify(record), text, json]) {
      for (const canary of [...canaries, "context_canary"])
        expect(out).not.toContain(canary);
      expect(out).toContain("disk unavailable");
      expect(out).toContain("EIO");
      expect(out).toContain("restore");
    }
  });

  it("442-F tries sinks independently and contains synchronous and async failure without replacing the product error", async () => {
    const original = new Error("original operation failure");
    const output = sink();
    output.error.mockImplementation(() => {
      throw new Error("console failed");
    });
    const defect = vi.fn();
    const base = {
      service: "platform",
      environment: "test",
      release: "test",
      trace_id: "trace_442",
    };
    const telemetry = new Telemetry(base, {}, output, undefined, defect);
    expect(telemetry.capture(original)).toEqual(expect.any(String));
    expect(defect).toHaveBeenCalledWith(
      expect.objectContaining({ message: original.message }),
      expect.objectContaining({ diagnostic_console: "sink_failed" }),
    );
    output.error.mockImplementation(() => {});
    defect.mockImplementation(() => {
      throw new Error("sentry failed");
    });
    expect(
      new Telemetry(base, {}, output, undefined, defect).capture(original),
    ).toBeDefined();
    expect(output.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "telemetry.delivery_failed",
        status: "sink_failed",
      }),
    );
    output.error.mockImplementation(() => {
      throw new Error("console failed");
    });
    output.warn.mockImplementation(() => {
      throw new Error("fallback failed");
    });
    expect(
      new Telemetry(base, {}, output, undefined, defect).capture(original),
    ).toEqual(expect.any(String));
    expect(original.message).toBe("original operation failure");
    await expect(
      new Telemetry(base, {}, output, undefined, defect).span(
        "workspace.ensure",
        () => Promise.reject(original),
      ),
    ).rejects.toBe(original);
    output.log.mockImplementation(() => {
      throw new Error("info failed");
    });
    await expect(
      new Telemetry(base, {}, output, undefined, defect).span(
        "workspace.ensure",
        async () => "original result",
      ),
    ).resolves.toBe("original result");
    const asyncOutput = sink();
    const asyncDefect = vi.fn(() =>
      Promise.reject(new Error("async sink failed")),
    );
    expect(
      new Telemetry(base, {}, asyncOutput, undefined, asyncDefect).capture(
        original,
      ),
    ).toBeDefined();
    await Promise.resolve();
    expect(asyncOutput.warn).toHaveBeenCalledTimes(1);
  });

  it("442-G shares occurrence identity through deep wrappers, isolates requests and ignores forged IDs", () => {
    const output = sink();
    const first = requestTelemetry(undefined, "req_first", "op_first", output);
    const root = Object.assign(new Error("same message"), {
      error_id: "forged",
    });
    const id = first.capture(root);
    expect(
      first
        .child({ project_id: "prj_one" })
        .capture(
          new Error("outer", { cause: new Error("middle", { cause: root }) }),
        ),
    ).toBe(id);
    const second = requestTelemetry(
      undefined,
      "req_second",
      "op_second",
      output,
    );
    expect(second.capture(root)).not.toBe(id);
    expect(
      first.capture(Object.assign(new Error("same message"), { error_id: id })),
    ).not.toBe(id);
    expect(output.error).toHaveBeenCalledTimes(3);
    expect(output.error.mock.calls[1]?.[0]).toMatchObject({
      request_id: "req_second",
      operation_id: "op_second",
    });
  });
});
