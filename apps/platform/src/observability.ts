import { newId, operatorReporting } from "@vibeeasy/contracts";
import { z } from "zod";
import {
  diagnosticData,
  getDiagnosticContext,
  normalizeError,
  projectPrivateError,
  redactDiagnosticString,
  VibeEasyError,
} from "./errors.js";
import { platformDefectCapture } from "./sentry.js";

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
  "oauth.token_validation_failed": z
    .object({
      origin_error_id: z.uuid(),
      source_delivery: z.literal("scheduled"),
    })
    .strict(),
  "workspace.compute_destroy": z
    .object({
      purpose: z.enum([
        "owned_test_reset",
        "cleanup",
        "lease_recovery",
        "operator_retirement",
        "idle_retirement",
      ]),
      outcome: OutcomeSchema,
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

const MAX_PRIVATE_CONTEXT_VALUE = 512;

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
      const value = diagnosticData(values, key);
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

/** Occurrence identity is independent of local console acceptance or hosted ingestion. */
interface CaptureReceipt {
  error_id: string;
  console: "emitted" | "not_emitted" | "sink_failed";
}

export class Telemetry {
  private readonly captured: WeakMap<object, CaptureReceipt>;
  private emittingViolation = false;

  /** Real capture-owner correlation; an operation ID does not imply a job handle. */
  get correlation(): { request_id?: string; operation_id?: string } {
    return {
      request_id: this.base.request_id,
      operation_id: this.context.operation_id,
    };
  }

  constructor(
    private readonly base: TelemetryBase,
    private readonly context: TelemetryContext = {},
    private readonly sink: TelemetrySink = consoleSink,
    captured?: WeakMap<object, CaptureReceipt>,
    private readonly captureDefect?: (
      exception: Error,
      fields: Record<string, unknown>,
    ) => void | Promise<void>,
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
      this.captureDefect,
    );
  }

  /** A retry starts a new trace/request but retains the logical operation. */
  retry(requestId = newId("request")): Telemetry {
    return new Telemetry(
      { ...this.base, request_id: requestId, trace_id: crypto.randomUUID() },
      { ...this.context, attempt: (this.context.attempt ?? 1) + 1 },
      this.sink,
      this.captured,
      this.captureDefect,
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
      this.emitStatus(
        "info",
        event,
        {
          duration_ms: Date.now() - start,
          outcome: "succeeded",
        },
        false,
      );
      return result;
    } catch (error) {
      this.emitStatus(
        "warn",
        event,
        {
          duration_ms: Date.now() - start,
          outcome: "failed",
          error_code: normalizeError(error).code,
        },
        false,
      );
      throw error;
    }
  }

  /** Call only at the response/protocol boundary. Nested layers enrich, then rethrow. */
  capture(error: unknown): string | undefined {
    return this.captureReceipt(error)?.error_id;
  }

  /** Native origin callers need local emission evidence as well as identity. */
  captureReceipt(error: unknown): Readonly<CaptureReceipt> | undefined {
    let receipt: CaptureReceipt | undefined;
    try {
      const { exception, evidence, objects } = projectPrivateError(error);
      const previous = objects
        .map((object) => this.captured.get(object))
        .find(Boolean);
      if (previous) return previous;
      const normalized = normalizeError(error);
      if (
        error instanceof VibeEasyError &&
        diagnosticData(error, "cause") == null &&
        normalized.definition.reporting === "expected"
      )
        return undefined;
      const errorId = crypto.randomUUID();
      receipt = { error_id: errorId, console: "not_emitted" };
      // Claim this occurrence before either sink can fail or reenter capture.
      for (const object of objects) this.captured.set(object, receipt);
      this.captured.set(normalized, receipt);
      const firstCause = evidence.nodes.find(
        (node) => node.parent === 0 && node.relation === "cause",
      );
      // Aggregates have branches, not a single arbitrary root.
      let deepest = evidence.nodes[0];
      while (deepest) {
        const child = evidence.nodes.find(
          (node) => node.parent === deepest?.id && node.relation === "cause",
        );
        if (!child) break;
        deepest = child;
      }
      const root =
        !evidence.incomplete &&
        !evidence.nodes.some((node) => node.relation === "aggregate") &&
        deepest?.id !== 0
          ? deepest
          : undefined;
      const reporting = operatorReporting(normalized.code);
      // Recognized customer compiler/module failures have restricted startup
      // diagnostics, not a platform-defect issue. Unknown native failures remain reportable.
      const applicationFailure =
        normalized.code === "workspace.unavailable" &&
        /^(?:SyntaxError:|Error(?: \[ERR_MODULE_NOT_FOUND\])?: Cannot find (?:module|package))/i.test(
          getDiagnosticContext(error)?.startup_failure_reason ?? "",
        );
      const level =
        reporting === "defect" && !applicationFailure ? "error" : "warn";
      const payload = {
        level,
        event: "platform.error",
        ...this.base,
        ...diagnosticFields(
          getDiagnosticContext(error) as Record<string, unknown> | undefined,
        ),
        // Trusted current request identity wins nested diagnostic collisions.
        ...diagnosticFields(this.context),
        error_id: errorId,
        error_code: normalized.code,
        "exception.type": exception.name,
        "exception.message": exception.message,
        ...(exception.stack ? { "exception.stacktrace": exception.stack } : {}),
        ...(firstCause
          ? {
              "exception.cause_type": firstCause.type,
              "exception.cause_message": firstCause.message,
            }
          : {}),
        ...(root
          ? {
              "exception.root_cause_type": root.type,
              "exception.root_cause_message": root.message,
            }
          : {}),
        "exception.evidence": evidence,
        exception,
      };
      let consoleFailed = false;
      try {
        this.sink[level](payload);
        receipt.console = "emitted";
      } catch {
        consoleFailed = true;
        receipt.console = "sink_failed";
      }
      let defectFailed = false;
      if (reporting !== "quiet" && !applicationFailure && this.captureDefect) {
        try {
          const result = this.captureDefect(exception, {
            ...payload,
            diagnostic_incomplete: evidence.incomplete ? "true" : "false",
            category:
              reporting === "operational" ? "operational" : "infrastructure",
            ...(consoleFailed ? { diagnostic_console: "sink_failed" } : {}),
          });
          // Async rejection is contained as well; queuing is not delivery evidence.
          if (result && typeof result.then === "function")
            void result.catch(() =>
              this.deliveryFailure(errorId, "defect_sink"),
            );
        } catch {
          defectFailed = true;
        }
      }
      if (consoleFailed) this.deliveryFailure(errorId, "console_sink");
      if (defectFailed) this.deliveryFailure(errorId, "defect_sink");
      return receipt;
    } catch {
      // Projection/delivery never replaces the product error or an allocated identity.
      return receipt;
    }
  }

  private deliveryFailure(errorId: string, sink: string): void {
    try {
      this.sink.warn({
        event: "telemetry.delivery_failed",
        ...this.base,
        error_id: errorId,
        sink,
        status: "sink_failed",
      });
    } catch {
      /* Bounded single fallback, never recursively capture. */
    }
  }
}

export function requestTelemetry(
  env:
    | {
        VIBEEASY_ENVIRONMENT?: string;
        VIBEEASY_RELEASE?: string;
        SENTRY_PLATFORM_DSN?: string;
      }
    | undefined,
  requestId = newId("request"),
  operationId: string = crypto.randomUUID(),
  sink: TelemetrySink = consoleSink,
  lifetime?: Pick<ExecutionContext, "waitUntil">,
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
    undefined,
    platformDefectCapture(env, lifetime, undefined, (fields) =>
      sink.warn(fields),
    ),
  );
}
