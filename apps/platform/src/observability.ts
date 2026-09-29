import { newId } from "@vibeeasy/contracts";
import { z } from "zod";
import {
  getDiagnosticContext,
  normalizeError,
  serializeDiagnosticError,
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
    private readonly sink: TelemetrySink = console,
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
      const normalized = normalizeError(error);
      if (normalized.definition.reporting !== "reportable") return undefined;

      const errorId = crypto.randomUUID();
      const minimal = { error_id: errorId, error_code: normalized.code };
      const rich = {
        ...getDiagnosticContext(error),
        ...serializeDiagnosticError(error),
        ...minimal,
      };
      const status = this.emitStatus("error", "platform.error", rich, false);
      if (status === "sink_failed") return undefined;
      if (
        status === "rejected" &&
        this.emitStatus("error", "platform.error", minimal, false) !== "emitted"
      ) {
        return undefined;
      }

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
