import { newId } from "@vibeeasy/contracts";
import { z } from "zod";
import {
  getDiagnosticContext,
  normalizeError,
  redactDiagnosticString,
  VibeEasyError,
} from "./errors.js";

export type Level = "info" | "warn" | "error";
type EmitStatus = "emitted" | "rejected" | "sink_failed";

export const OutcomeSchema = z.enum(["succeeded", "failed", "unknown"]);
export type Outcome = z.infer<typeof OutcomeSchema>;

export const TelemetryContextSchema = z
  .object({
    operation_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    attempt: z.number().int().positive().optional(),
    actor_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    workspace_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    project_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    deployment_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    provider: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    provider_operation: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    provider_request_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    resource_type: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
    resource_id: z
      .string()
      .max(128)
      .regex(/^[a-zA-Z0-9_.:-]+$/)
      .optional(),
  })
  .strict();

export type TelemetryContext = z.infer<typeof TelemetryContextSchema>;

/** Only these primitive, operational values may enter platform telemetry context. */
export type TelemetryFields = TelemetryContext;

export const telemetryEvents = {
  "browser.open_phase_failed": z
    .object({
      phase: z.enum(["connect", "context", "page", "navigate", "response"]),
      failure_kind: z
        .string()
        .max(128)
        .regex(/^browser_[a-z_]+$/),
    })
    .strict(),
  "request.completed": z
    .object({
      duration_ms: z.number().nonnegative(),
      outcome: OutcomeSchema,
    })
    .strict(),
  "workspace.ensure": z
    .object({
      duration_ms: z.number().nonnegative(),
      outcome: OutcomeSchema,
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
    })
    .strict(),
  "workspace.failed": z
    .object({
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/),
    })
    .strict(),
  "workspace.startup_phase": z
    .object({
      provider_operation: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/),
      duration_ms: z.number().nonnegative(),
      resource_type: z
        .enum(["warm", "cold"])
        .or(
          z
            .string()
            .max(128)
            .regex(/^[a-zA-Z0-9_.-]+$/),
        )
        .optional(),
    })
    .strict(),
  "workspace.ready": z
    .object({
      project_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      duration_ms: z.number().nonnegative().optional(),
    })
    .strict(),
  "workspace.checkpoint": z
    .object({
      duration_ms: z.number().nonnegative(),
      outcome: OutcomeSchema,
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
    })
    .strict(),
  "checkpoint.completed": z.object({}).strict(),
  "checkpoint.failed": z
    .object({
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/),
    })
    .strict(),
  "workspace.exec": z
    .object({
      executable: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:/-]+$/),
      duration_ms: z.number().nonnegative().optional(),
      exit_code: z.number().int().optional(),
      outcome: OutcomeSchema.optional(),
    })
    .strict(),
  "github.policy_denied": z
    .object({
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/),
    })
    .strict(),
  "platform.error": z
    .object({
      error_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/),
      error_code: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/),
      phase: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      project_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      workspace_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      deployment_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      provider: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      provider_operation: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      provider_request_id: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.:-]+$/)
        .optional(),
      attempt: z.number().int().positive().optional(),
      provider_failure_kind: z
        .enum(["not_started", "outcome_unknown", "stale_runtime", "other"])
        .optional(),
      sandbox_reason: z
        .enum([
          "container_starting",
          "container_unhealthy",
          "container_replaced",
          "rpc_upgrade_failed",
        ])
        .optional(),
      retry_after_ms: z.number().int().nonnegative().max(300_000).optional(),
      remaining_ms: z.number().int().nonnegative().optional(),
      phase_duration_ms: z.number().int().nonnegative().optional(),
      "exception.type": z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
      "exception.message": z.string().max(512).optional(),
      "exception.stacktrace": z.string().max(4096).optional(),
      "exception.cause_type": z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
      "exception.cause_message": z.string().max(512).optional(),
      "exception.root_cause_type": z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
      "exception.root_cause_message": z.string().max(512).optional(),
    })
    .strict(),
  "telemetry.invalid": z
    .object({
      invalid_event: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
      reason: z
        .string()
        .max(128)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
    })
    .strict(),
} as const;

export type TelemetryEventCatalog = typeof telemetryEvents;
export type TelemetryEventName = keyof TelemetryEventCatalog;

export type EventPayload<E extends TelemetryEventName> = z.infer<
  TelemetryEventCatalog[E]
>;

type HasRequiredKeys<T> = {
  [K in keyof T]-?: Record<string, never> extends Pick<T, K> ? never : K;
}[keyof T] extends never
  ? false
  : true;

export type EventFieldsArg<E extends TelemetryEventName> =
  HasRequiredKeys<EventPayload<E>> extends true
    ? [fields: EventPayload<E>]
    : [fields?: EventPayload<E>];

export type SpanEventName = {
  [K in TelemetryEventName]: EventPayload<K> extends {
    duration_ms: number;
    outcome: Outcome;
  }
    ? K
    : never;
}[TelemetryEventName];

export interface TelemetryBase {
  service: string;
  environment: string;
  release: string;
  request_id?: string;
  trace_id: string;
}

export interface TelemetrySink {
  log(value: object): void;
  warn(value: object): void;
  error(value: object): void;
}

// Console receives a native Error as a separate argument so Workers Logs can
// retain its exception name and stack. The copy is redacted before it crosses
// the logging boundary; the original thrown object is never mutated.
const consoleSink: TelemetrySink = {
  log: (value) => console.log(value),
  warn: (value) =>
    "exception" in value
      ? console.warn(value, value.exception)
      : console.warn(value),
  error: (value) =>
    "exception" in value
      ? console.error(value, value.exception)
      : console.error(value),
};

// Local log-size safeguards, not public result limits or operator knobs.
const MAX_PRIVATE_CAUSE_DEPTH = 8;
const MAX_PRIVATE_EXCEPTION_TEXT = 16_384;
const MAX_PRIVATE_CONTEXT_VALUE = 512;

function privateException(
  error: unknown,
  seen = new Set<unknown>(),
  depth = 0,
): Error {
  if (seen.has(error) || depth >= MAX_PRIVATE_CAUSE_DEPTH)
    return new Error("[cause chain truncated]");
  seen.add(error);
  let message = "Unknown thrown value";
  let name = "Error";
  let stack: string | undefined;
  let cause: unknown;
  try {
    if (error instanceof Error) {
      message = error.message;
      name = error.name;
      stack = error.stack;
      cause = error.cause;
    } else if (typeof error === "string") {
      message = error;
    }
  } catch {
    // A hostile getter cannot prevent capture of the remaining evidence.
  }
  const safeCause =
    cause == null ? undefined : privateException(cause, seen, depth + 1);
  const copy = new Error(
    redactDiagnosticString(message).slice(0, MAX_PRIVATE_EXCEPTION_TEXT),
    safeCause ? { cause: safeCause } : undefined,
  );
  copy.name = redactDiagnosticString(name).slice(0, 128);
  if (stack)
    copy.stack = redactDiagnosticString(stack).slice(
      0,
      MAX_PRIVATE_EXCEPTION_TEXT,
    );
  return copy;
}

function diagnosticFields(
  values: Record<string, unknown> | undefined,
): Record<string, string | number> {
  const safe: Record<string, string | number> = {};
  if (!values) return safe;
  let keys: string[];
  try {
    keys = Object.keys(values);
  } catch {
    return safe;
  }
  for (const key of keys) {
    if (
      !/^[a-z][a-z0-9_]*$/.test(key) ||
      key === "error_id" ||
      key === "error_code"
    )
      continue;
    if (
      /(?:secret|token|password|cookie|authorization|body|source|stdout|stderr|prompt|credential|private_key)/i.test(
        key,
      )
    )
      continue;
    try {
      const value = values[key];
      if (typeof value === "string")
        safe[key] = redactDiagnosticString(value).slice(
          0,
          MAX_PRIVATE_CONTEXT_VALUE,
        );
      else if (typeof value === "number" && Number.isFinite(value))
        safe[key] = value;
    } catch {
      // One bad provider diagnostic cannot discard the exception event.
    }
  }
  return safe;
}

function sanitizeSafeValues(
  obj: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "number" && Number.isFinite(value)) {
      result[key] = value;
    } else if (
      key === "exception.message" ||
      key === "exception.cause_message" ||
      key === "exception.root_cause_message"
    ) {
      if (typeof value === "string" && value.length <= 512) {
        result[key] = value;
      }
    } else if (key === "exception.stacktrace") {
      if (typeof value === "string" && value.length <= 4096) {
        result[key] = value;
      }
    } else if (
      typeof value === "string" &&
      value.length <= 128 &&
      /^[a-zA-Z0-9_.:/-]+$/.test(value)
    ) {
      result[key] = value;
    }
  }
  return result;
}

export class Telemetry {
  private readonly captured: WeakMap<object, string>;
  private emittingViolation = false;

  constructor(
    private readonly base: TelemetryBase,
    private readonly context: TelemetryContext = {},
    private readonly sink: TelemetrySink = consoleSink,
    captured?: WeakMap<object, string>,
  ) {
    this.captured = captured ?? new WeakMap();
  }

  private get isProduction(): boolean {
    return this.base.environment === "production";
  }

  private emitViolation(reason: string, invalidEvent?: string): void {
    if (this.emittingViolation) {
      return;
    }
    this.emittingViolation = true;
    try {
      const sanitizedEvent =
        typeof invalidEvent === "string" &&
        invalidEvent.length <= 128 &&
        /^[a-zA-Z0-9_.-]+$/.test(invalidEvent)
          ? invalidEvent
          : undefined;
      const sanitizedReason =
        typeof reason === "string" &&
        reason.length <= 128 &&
        /^[a-zA-Z0-9_.-]+$/.test(reason)
          ? reason
          : "invalid";
      this.sink.warn({
        level: "warn",
        event: "telemetry.invalid",
        ...this.base,
        ...(sanitizedEvent ? { invalid_event: sanitizedEvent } : {}),
        reason: sanitizedReason,
      });
    } catch {
      // In production, fallback logging errors must never propagate
    } finally {
      this.emittingViolation = false;
    }
  }

  child(fields: TelemetryContext): Telemetry {
    const parseResult = TelemetryContextSchema.safeParse(fields);
    if (!parseResult.success) {
      if (!this.isProduction) {
        throw new Error(
          `Invalid telemetry context: ${parseResult.error.message}`,
        );
      }
      this.emitViolation("invalid_context");
      return this;
    }
    return new Telemetry(
      this.base,
      { ...this.context, ...parseResult.data },
      this.sink,
      this.captured,
    );
  }

  /** A retry starts a new trace/request but retains the logical operation. */
  retry(requestId = newId("request")): Telemetry {
    return new Telemetry(
      { ...this.base, request_id: requestId, trace_id: crypto.randomUUID() },
      { ...this.context, attempt: (this.context.attempt ?? 1) + 1 },
      this.sink,
      this.captured,
    );
  }

  emit<E extends TelemetryEventName>(
    level: Level,
    event: E,
    ...args: EventFieldsArg<E>
  ): void {
    const rawFields = args[0] as Record<string, unknown> | undefined;
    this.emitStatus(level, event, rawFields, !this.isProduction);
  }

  private emitStatus(
    level: Level,
    event: TelemetryEventName,
    rawFields: Record<string, unknown> | undefined,
    strict: boolean,
  ): EmitStatus {
    const schema = (telemetryEvents as Record<string, z.ZodTypeAny>)[event];
    if (!schema) {
      if (strict) {
        throw new Error(`Unknown telemetry event: ${String(event)}`);
      }
      this.emitViolation("unknown_event", String(event));
      return "rejected";
    }

    const parseResult = schema.safeParse(rawFields ?? {});
    if (!parseResult.success) {
      if (strict) {
        throw new Error(
          `Invalid telemetry payload for event '${String(event)}': ${parseResult.error.message}`,
        );
      }
      this.emitViolation("invalid_payload", String(event));
      return "rejected";
    }

    const payload = {
      level,
      event,
      ...this.base,
      ...sanitizeSafeValues(this.context),
      ...sanitizeSafeValues(parseResult.data as Record<string, unknown>),
    };

    try {
      this.sink[level === "info" ? "log" : level](payload);
      return "emitted";
    } catch (err) {
      if (strict) throw err;
      return "sink_failed";
    }
  }

  info<E extends TelemetryEventName>(
    event: E,
    ...args: EventFieldsArg<E>
  ): void {
    this.emit("info", event, ...args);
  }

  warn<E extends TelemetryEventName>(
    event: E,
    ...args: EventFieldsArg<E>
  ): void {
    this.emit("warn", event, ...args);
  }

  async span<T>(event: SpanEventName, action: () => Promise<T>): Promise<T> {
    const start = Date.now();
    try {
      const result = await action();
      this.info(event, {
        duration_ms: Date.now() - start,
        outcome: "succeeded",
      } as EventPayload<typeof event>);
      return result;
    } catch (error) {
      this.warn(event, {
        duration_ms: Date.now() - start,
        outcome: "failed",
        error_code: normalizeError(error).code,
      } as EventPayload<typeof event>);
      throw error;
    }
  }

  /** Call only at the response/protocol boundary. Nested layers enrich, then rethrow. */
  capture(error: unknown): string | undefined {
    const key = typeof error === "object" && error !== null ? error : null;
    let previous = key && this.captured.get(key);
    let cause: object | undefined;
    try {
      if (
        key &&
        "cause" in key &&
        typeof key.cause === "object" &&
        key.cause !== null
      ) {
        cause = key.cause;
        previous ??= this.captured.get(cause);
      }
    } catch {
      // Hostile error getters cannot prevent diagnostic capture.
    }
    if (previous) return previous;

    try {
      const exception = privateException(error);
      const normalized = normalizeError(error);
      // Pure domain outcomes have no infrastructure exception to capture.
      const underlying = error instanceof VibeEasyError ? error.cause : error;
      if (
        error instanceof VibeEasyError &&
        underlying == null &&
        normalized.definition.reporting === "expected"
      )
        return undefined;

      const errorId = crypto.randomUUID();
      const firstCause =
        exception.cause instanceof Error ? exception.cause : undefined;
      const rootCause =
        firstCause?.cause instanceof Error ? firstCause.cause : undefined;
      const level: "warn" | "error" =
        normalized.definition.reporting === "reportable" ? "error" : "warn";
      const payload = {
        level,
        event: "platform.error",
        ...this.base,
        ...diagnosticFields(this.context),
        ...diagnosticFields(
          getDiagnosticContext(error) as Record<string, unknown> | undefined,
        ),
        error_id: errorId,
        error_code: normalized.code,
        "exception.type": exception.name,
        "exception.message": exception.message,
        ...(exception.stack ? { "exception.stacktrace": exception.stack } : {}),
        ...(firstCause
          ? {
              "exception.cause_type": firstCause.name,
              "exception.cause_message": firstCause.message,
            }
          : {}),
        ...(rootCause
          ? {
              "exception.root_cause_type": rootCause.name,
              "exception.root_cause_message": rootCause.message,
            }
          : {}),
        exception,
      };
      this.sink[level](payload);

      if (key) this.captured.set(key, errorId);
      if (cause) this.captured.set(cause, errorId);
      if (normalized !== key) this.captured.set(normalized, errorId);
      return errorId;
    } catch {
      // Telemetry failure never replaces the product error or creates a dangling ID.
      return undefined;
    }
  }
}

export function requestTelemetry(
  env: { VIBEEASY_ENVIRONMENT?: string; VIBEEASY_RELEASE?: string } | undefined,
  requestId = newId("request"),
  operationId: string = crypto.randomUUID(),
  sink: TelemetrySink = consoleSink,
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
