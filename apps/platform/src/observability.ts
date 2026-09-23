import { newId } from "@vibeeasy/protocol";
import { normalizeError } from "./errors.js";

type Level = "info" | "warn" | "error";
type Outcome = "succeeded" | "failed" | "unknown";

/** Only these primitive, operational values may enter platform telemetry. */
export interface TelemetryFields {
  operation_id?: string;
  attempt?: number;
  actor_id?: string;
  workspace_id?: string;
  app_id?: string;
  deployment_id?: string;
  duration_ms?: number;
  outcome?: Outcome;
  error_id?: string;
  error_code?: string;
  provider?: string;
  provider_operation?: string;
  provider_request_id?: string;
  resource_type?: string;
  resource_id?: string;
  executable?: string;
  exit_code?: number;
}

const allowed = new Set<keyof TelemetryFields>([
  "operation_id",
  "attempt",
  "actor_id",
  "workspace_id",
  "app_id",
  "deployment_id",
  "duration_ms",
  "outcome",
  "error_id",
  "error_code",
  "provider",
  "provider_operation",
  "provider_request_id",
  "resource_type",
  "resource_id",
  "executable",
  "exit_code",
]);

function safeFields(
  fields: Record<string, unknown>,
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!allowed.has(key as keyof TelemetryFields)) continue;
    if (typeof value === "number" && Number.isFinite(value))
      result[key] = value;
    if (
      typeof value === "string" &&
      value.length <= 128 &&
      /^[a-zA-Z0-9_.:-]+$/.test(value)
    )
      result[key] = value;
  }
  return result;
}

export interface TelemetrySink {
  log(value: object): void;
  warn(value: object): void;
  error(value: object): void;
}

export class Telemetry {
  private readonly captured: WeakMap<object, string>;

  constructor(
    private readonly base: {
      service: string;
      environment: string;
      release: string;
      request_id?: string;
      trace_id: string;
    },
    private readonly fields: TelemetryFields = {},
    private readonly sink: TelemetrySink = console,
    captured?: WeakMap<object, string>,
  ) {
    this.captured = captured ?? new WeakMap();
  }

  child(fields: TelemetryFields): Telemetry {
    return new Telemetry(
      this.base,
      { ...this.fields, ...fields },
      this.sink,
      this.captured,
    );
  }

  /** A retry starts a new trace/request but retains the logical operation. */
  retry(requestId = newId("request")): Telemetry {
    return new Telemetry(
      { ...this.base, request_id: requestId, trace_id: crypto.randomUUID() },
      { ...this.fields, attempt: (this.fields.attempt ?? 1) + 1 },
      this.sink,
    );
  }

  emit(level: Level, event: string, fields: TelemetryFields = {}): void {
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(event))
      throw new Error("Telemetry event must be a static dotted identifier");
    this.sink[level === "info" ? "log" : level]({
      level,
      event,
      ...this.base,
      ...safeFields({ ...this.fields, ...fields }),
    });
  }

  info(event: string, fields?: TelemetryFields): void {
    this.emit("info", event, fields);
  }
  warn(event: string, fields?: TelemetryFields): void {
    this.emit("warn", event, fields);
  }

  async span<T>(event: string, action: () => Promise<T>): Promise<T> {
    const start = Date.now();
    try {
      const result = await action();
      this.info(event, {
        duration_ms: Date.now() - start,
        outcome: "succeeded",
      });
      return result;
    } catch (error) {
      this.warn(event, {
        duration_ms: Date.now() - start,
        outcome: "failed",
        error_code: normalizeError(error).code,
      });
      throw error;
    }
  }

  /** Call only at the response/protocol boundary. Nested layers enrich, then rethrow. */
  capture(error: unknown): string {
    const key = typeof error === "object" && error !== null ? error : null;
    const previous = key && this.captured.get(key);
    if (previous) return previous;
    const errorId = crypto.randomUUID();
    if (key) this.captured.set(key, errorId);
    const normalized = normalizeError(error);
    if (normalized.definition.reporting === "reportable") {
      if (typeof error === "object" && error !== null) {
        this.sink.error(error);
      }
      this.emit("error", "platform.error", {
        error_id: errorId,
        error_code: normalized.code,
      });
    }
    return errorId;
  }
}

export function requestTelemetry(
  env: { VIBEEASY_ENVIRONMENT?: string; VIBEEASY_RELEASE?: string } | undefined,
  requestId = newId("request"),
  operationId: string = crypto.randomUUID(),
  sink: TelemetrySink = console,
): Telemetry {
  return new Telemetry(
    {
      service: "platform",
      environment: env?.VIBEEASY_ENVIRONMENT ?? "local",
      release: env?.VIBEEASY_RELEASE ?? "local",
      request_id: requestId,
      trace_id: crypto.randomUUID(),
    },
    { operation_id: operationId, attempt: 1 },
    sink,
  );
}
