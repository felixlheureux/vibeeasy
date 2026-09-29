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
import { z } from "zod";

export const DiagnosticContextSchema = z
  .object({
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
  })
  .strict();

export type DiagnosticContext = z.infer<typeof DiagnosticContextSchema>;

export interface SerializedDiagnosticException {
  "exception.type": string;
  "exception.message"?: string;
  "exception.stacktrace"?: string;
  "exception.cause_type"?: string;
  "exception.cause_message"?: string;
  "exception.root_cause_type"?: string;
  "exception.root_cause_message"?: string;
}

const DIAGNOSTIC_MAP = new WeakMap<object, DiagnosticContext>();

export function getDiagnosticContext(
  error: unknown,
): DiagnosticContext | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const direct =
    error instanceof VibeEasyError && error.diagnostic
      ? error.diagnostic
      : DIAGNOSTIC_MAP.get(error);
  if (direct) return direct;
  if ("cause" in error && error.cause) {
    return getDiagnosticContext(error.cause);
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
      if (!(key in DiagnosticContextSchema.shape)) continue;
      try {
        const value = context[key as keyof DiagnosticContext];
        if (typeof value === "string" && value.length <= 512)
          filtered[key] = value;
        if (typeof value === "number" && Number.isFinite(value))
          filtered[key] = value;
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

const MAX_MESSAGE_LENGTH = 512;
const MAX_STACK_LENGTH = 4096;
const MAX_CAUSE_DEPTH = 3;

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

function safeBoundedString(str: string, maxLength: number): string {
  const redacted = redactDiagnosticString(str.trim());
  if (redacted.length <= maxLength) return redacted;
  return `${redacted.slice(0, maxLength - 16)}... [truncated]`;
}

function safeExceptionType(val: unknown): string {
  if (typeof val === "object" && val !== null) {
    try {
      const name = (val as { name?: unknown }).name;
      if (
        typeof name === "string" &&
        name.length <= 128 &&
        /^[a-zA-Z0-9_.-]+$/.test(name)
      ) {
        return name;
      }
      const constructorName = val.constructor?.name;
      if (
        typeof constructorName === "string" &&
        constructorName.length <= 128 &&
        /^[a-zA-Z0-9_.-]+$/.test(constructorName)
      ) {
        return constructorName;
      }
    } catch {
      // In case getters throw
    }
    return "Error";
  }
  if (typeof val === "string") return "string";
  if (typeof val === "number") return "number";
  if (typeof val === "boolean") return "boolean";
  return "UnknownError";
}

function safeStacktrace(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  try {
    const rawStack = (error as { stack?: unknown }).stack;
    if (typeof rawStack !== "string" || !rawStack.trim()) return undefined;
    return safeBoundedString(rawStack, MAX_STACK_LENGTH);
  } catch {
    return undefined;
  }
}

interface CauseInfo {
  type: string;
  message?: string;
}

function traverseCauses(
  error: unknown,
  maxDepth = MAX_CAUSE_DEPTH,
): CauseInfo[] {
  const causes: CauseInfo[] = [];
  if (typeof error !== "object" || error === null) return causes;

  const seen = new Set<unknown>([error]);
  let current: unknown;
  try {
    current = (error as { cause?: unknown }).cause;
  } catch {
    return causes;
  }

  while (
    current !== undefined &&
    current !== null &&
    causes.length < maxDepth
  ) {
    if (seen.has(current)) {
      break;
    }
    seen.add(current);

    const type = safeExceptionType(current);
    let message: string | undefined;
    if (typeof current === "object" && current !== null) {
      try {
        const rawMsg = (current as { message?: unknown }).message;
        if (typeof rawMsg === "string") {
          message = safeBoundedString(rawMsg, MAX_MESSAGE_LENGTH);
        }
      } catch {
        // Getter threw
      }
    } else if (typeof current === "string") {
      message = safeBoundedString(current, MAX_MESSAGE_LENGTH);
    }

    causes.push({ type, message });

    if (typeof current === "object" && current !== null) {
      try {
        current = (current as { cause?: unknown }).cause;
      } catch {
        break;
      }
    } else {
      break;
    }
  }

  return causes;
}

export function serializeDiagnosticError(
  error: unknown,
): SerializedDiagnosticException {
  try {
    const type = safeExceptionType(error);
    let message: string | undefined;

    if (typeof error === "object" && error !== null) {
      try {
        const rawMsg = (error as { message?: unknown }).message;
        if (typeof rawMsg === "string") {
          message = safeBoundedString(rawMsg, MAX_MESSAGE_LENGTH);
        }
      } catch {
        // Getter threw
      }
    } else if (typeof error === "string") {
      message = safeBoundedString(error, MAX_MESSAGE_LENGTH);
    } else if (typeof error === "number" || typeof error === "boolean") {
      message = String(error);
    }

    const stacktrace = safeStacktrace(error);
    const causes = traverseCauses(error);

    const result: SerializedDiagnosticException = {
      "exception.type": type,
    };
    if (message) {
      result["exception.message"] = message;
    }
    if (stacktrace) {
      result["exception.stacktrace"] = stacktrace;
    }
    if (causes[0]) {
      result["exception.cause_type"] = causes[0].type;
      if (causes[0].message) {
        result["exception.cause_message"] = causes[0].message;
      }
    }
    if (causes[1]) {
      result["exception.root_cause_type"] = causes[1].type;
      if (causes[1].message) {
        result["exception.root_cause_message"] = causes[1].message;
      }
    }

    return result;
  } catch {
    return {
      "exception.type": "UnknownError",
    };
  }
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
  readonly safeDetails?: SafeDetailsFor<C>;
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
