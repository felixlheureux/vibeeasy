import {
  type ErrorCode,
  type ErrorDefinition,
  type ErrorSafeDetailsMap,
  errors,
  type ProblemDetails,
  ProblemDetailsSchema,
  type PublicError,
  PublicErrorSchema,
} from "@vibeeasy/contracts";

export interface DiagnosticContext {
  phase?: string;
  project_id?: string;
  workspace_id?: string;
  deployment_id?: string;
  provider?: string;
  provider_operation?: string;
  git_operation?: string;
  configured_timeout_ms?: number;
  git_exit_code?: number;
  git_timed_out?: string;
  git_trace_root_exited?: string;
  git_trace_root_exit_code?: number;
  provider_request_id?: string;
  attempt?: number;
  provider_failure_kind?: string;
  sandbox_reason?: string;
  retry_after_ms?: number;
  reconciliation_status?: string;
  remaining_ms?: number;
  phase_duration_ms?: number;
  process_state?: string;
  startup_status_inspection?: string;
  startup_output_inspection?: string;
  startup_output_truncated?: string;
  startup_cleanup?: string;
  startup_output_category?: string;
  startup_output_bytes?: number;
}

const DIAGNOSTIC_CONTEXT_KEYS = new Set<keyof DiagnosticContext>([
  "phase",
  "project_id",
  "workspace_id",
  "deployment_id",
  "provider",
  "provider_operation",
  "git_operation",
  "configured_timeout_ms",
  "git_exit_code",
  "git_timed_out",
  "git_trace_root_exited",
  "git_trace_root_exit_code",
  "provider_request_id",
  "attempt",
  "provider_failure_kind",
  "sandbox_reason",
  "retry_after_ms",
  "reconciliation_status",
  "remaining_ms",
  "phase_duration_ms",
  "process_state",
  "startup_status_inspection",
  "startup_output_inspection",
  "startup_output_truncated",
  "startup_cleanup",
  "startup_output_category",
  "startup_output_bytes",
]);
const DIAGNOSTIC_NUMBER_KEYS = new Set<keyof DiagnosticContext>([
  "attempt",
  "configured_timeout_ms",
  "git_exit_code",
  "git_trace_root_exit_code",
  "retry_after_ms",
  "remaining_ms",
  "phase_duration_ms",
  "startup_output_bytes",
]);

const DIAGNOSTIC_MAP = new WeakMap<object, DiagnosticContext>();

export function getDiagnosticContext(
  error: unknown,
): DiagnosticContext | undefined {
  const seen = new Set<object>();
  let current = error;
  while (
    typeof current === "object" &&
    current !== null &&
    !seen.has(current)
  ) {
    seen.add(current);
    try {
      const direct =
        current instanceof VibeEasyError && current.diagnostic
          ? current.diagnostic
          : DIAGNOSTIC_MAP.get(current);
      if (direct) return direct;
      current = "cause" in current ? current.cause : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function enrichError<T>(error: T, context: DiagnosticContext): T {
  if (typeof error !== "object" || error === null) return error;
  try {
    // Retain each usable operational field independently. A novel provider
    // value cannot erase every other diagnostic attached to the exception.
    const filtered: Record<string, string | number> = {};
    for (const key of Object.keys(context)) {
      if (!DIAGNOSTIC_CONTEXT_KEYS.has(key as keyof DiagnosticContext))
        continue;
      try {
        const value = context[key as keyof DiagnosticContext];
        if (DIAGNOSTIC_NUMBER_KEYS.has(key as keyof DiagnosticContext)) {
          if (typeof value === "number" && Number.isFinite(value))
            filtered[key] = value;
        } else if (typeof value === "string" && value.length <= 512) {
          filtered[key] = value;
        }
      } catch {
        // Skip only the field with an unsafe getter.
      }
    }
    if (Object.keys(filtered).length) {
      const existing = getDiagnosticContext(error);
      const merged = { ...existing, ...filtered } as DiagnosticContext;
      if (error instanceof VibeEasyError) error.diagnostic = merged;
      DIAGNOSTIC_MAP.set(error, merged);
    }
  } catch {
    // Non-throwing guarantee
  }
  return error;
}

/**
 * Redact sensitive tokens, authorization credentials, and obvious secrets.
 */
export function redactDiagnosticString(raw: string): string {
  if (typeof raw !== "string") return "";
  let redacted = raw;

  // Bearer / Basic auth tokens
  redacted = redacted.replace(
    /bearer\s+[a-zA-Z0-9_.-]+/gi,
    "Bearer [REDACTED]",
  );
  redacted = redacted.replace(/basic\s+[a-zA-Z0-9+/=]+/gi, "Basic [REDACTED]");

  // JWTs
  redacted = redacted.replace(
    /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
    "[REDACTED_JWT]",
  );

  // GitHub tokens
  redacted = redacted.replace(
    /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
    "[REDACTED_TOKEN]",
  );

  // URL credentials: http://user:password@host
  redacted = redacted.replace(
    /([a-zA-Z]+:\/\/[^/:]+:)[^@/]+(@)/g,
    "$1[REDACTED]$2",
  );

  // Password / token / secret / credential assignments
  redacted = redacted.replace(
    /(?:password|secret|token|api_key|apikey|private_key|client_secret|access_token|refresh_token|auth_token)\s*[:=]\s*['"]?[^\s,'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    },
  );

  // Cookie headers / sessions
  redacted = redacted.replace(
    /(?:cookie|session)\s*[:=]\s*['"]?[^\s,;'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    },
  );

  // Authorization headers
  redacted = redacted.replace(
    /authorization\s*:\s*[^\r\n,;]+/gi,
    "Authorization: [REDACTED]",
  );

  // Private key blocks and database URI passwords are credentials, even when
  // they appear inside an otherwise useful provider exception.
  redacted = redacted.replace(
    /-----BEGIN (?:[A-Z ]* )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z ]* )?PRIVATE KEY-----/g,
    "[REDACTED_PRIVATE_KEY]",
  );
  redacted = redacted.replace(
    /((?:postgres(?:ql)?|https?):\/\/[^\s/:@]+:)[^\s@/]+(@)/gi,
    "$1[REDACTED]$2",
  );

  return redacted;
}

export type SafeDetailsFor<C extends ErrorCode> =
  C extends keyof ErrorSafeDetailsMap ? ErrorSafeDetailsMap[C] : undefined;

type ErrorOptions<C extends ErrorCode> = {
  details?: SafeDetailsFor<C>;
  diagnostic?: DiagnosticContext;
} & ((typeof errors)[C]["cause"] extends "required"
  ? { cause: unknown }
  : (typeof errors)[C]["cause"] extends "forbidden"
    ? { cause?: never }
    : { cause?: unknown });

type ConstructorArgs<C extends ErrorCode> =
  (typeof errors)[C]["cause"] extends "required"
    ? [options: ErrorOptions<C>]
    : [options?: ErrorOptions<C>];

export class VibeEasyError<C extends ErrorCode = ErrorCode> extends Error {
  readonly definition: ErrorDefinition;
  readonly safeDetails: SafeDetailsFor<C> | undefined;
  diagnostic?: DiagnosticContext;

  get status(): number {
    return this.definition.status;
  }

  constructor(
    readonly code: C,
    ...[options]: ConstructorArgs<C>
  ) {
    const policy = errors[code].cause;
    const supplied = options !== undefined && "cause" in options;
    if (policy === "required" && (!supplied || options.cause == null)) {
      throw new Error("error_cause_required");
    }
    if (policy === "forbidden" && supplied) {
      throw new Error("error_cause_forbidden");
    }
    super(errors[code].detail, options ? { cause: options.cause } : undefined);
    this.name = "VibeEasyError";
    this.definition = errors[code];
    this.safeDetails = options?.details;
    if (options?.diagnostic) {
      enrichError(this, options.diagnostic);
    }
  }
}

export function normalizeError(error: unknown): VibeEasyError {
  if (error instanceof VibeEasyError) return error;
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string" &&
    (error as { code: string }).code in errors
  ) {
    const code = (error as { code: ErrorCode }).code;
    // Foreign coded errors retain their public semantics, while the catalog
    // decides whether their original identity belongs in the cause chain.
    return new VibeEasyError(
      code,
      errors[code].cause === "forbidden" ? undefined : { cause: error },
    );
  }
  // Provider details remain internal; only a known transient condition is normalized.
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 429
  )
    return new VibeEasyError("provider.rate_limited", { cause: error });
  return new VibeEasyError("internal.unexpected", { cause: error });
}

export function publicError(
  error: unknown,
  errorId?: string,
  operationId?: string,
): PublicError {
  const normalized = normalizeError(error);
  const { title, detail, retry, next_action } = normalized.definition;
  const candidate = {
    code: normalized.code,
    title,
    detail,
    retry,
    ...(next_action ? { next_action } : {}),
    ...(normalized.safeDetails ? { details: normalized.safeDetails } : {}),
    ...(errorId ? { error_id: errorId } : {}),
    ...(operationId ? { operation_id: operationId } : {}),
  };
  return PublicErrorSchema.parse(candidate);
}

export function restError(
  error: unknown,
  errorId?: string,
  operationId?: string,
): Response {
  const normalized = normalizeError(error);
  const candidate = {
    type: `https://vibeeasy.dev/problems/${normalized.code}`,
    status: normalized.definition.status,
    ...publicError(normalized, errorId, operationId),
  };
  const body: ProblemDetails = ProblemDetailsSchema.parse(candidate);
  return new Response(JSON.stringify(body), {
    status: normalized.definition.status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

export function mcpToolError(
  error: unknown,
  errorId?: string,
  operationId?: string,
) {
  const body = publicError(error, errorId, operationId);
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(body),
      },
    ],
    isError: true as const,
  };
}
