import {
  type ErrorCode,
  type ErrorSafeDetailsMap,
  errors,
} from "@vibeeasy/protocol";

export type SafeDetailsFor<C extends ErrorCode> =
  C extends keyof ErrorSafeDetailsMap ? ErrorSafeDetailsMap[C] : undefined;

export class VibeEasyError<C extends ErrorCode = ErrorCode> extends Error {
  readonly definition;
  readonly safeDetails?: SafeDetailsFor<C>;

  get status(): number {
    return this.definition.status;
  }

  constructor(
    readonly code: C,
    options?: {
      cause?: unknown;
      details?: SafeDetailsFor<C>;
    },
  ) {
    super(errors[code].detail, options ? { cause: options.cause } : undefined);
    this.name = "VibeEasyError";
    this.definition = errors[code];
    this.safeDetails = options?.details;
  }
}

export function normalizeError(error: unknown): VibeEasyError {
  if (error instanceof VibeEasyError) return error;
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
) {
  const normalized = normalizeError(error);
  const { title, detail, retry } = normalized.definition;
  return {
    code: normalized.code,
    title,
    detail,
    retry,
    ...(normalized.safeDetails ? { details: normalized.safeDetails } : {}),
    ...(errorId ? { error_id: errorId } : {}),
    ...(operationId ? { operation_id: operationId } : {}),
  };
}

export function restError(
  error: unknown,
  errorId?: string,
  operationId?: string,
): Response {
  const normalized = normalizeError(error);
  const body = publicError(normalized, errorId, operationId);
  return new Response(
    JSON.stringify({
      type: `https://vibeeasy.dev/problems/${normalized.code}`,
      status: normalized.definition.status,
      ...body,
    }),
    {
      status: normalized.definition.status,
      headers: { "Content-Type": "application/problem+json" },
    },
  );
}

export function mcpToolError(
  error: unknown,
  errorId?: string,
  operationId?: string,
) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(publicError(error, errorId, operationId)),
      },
    ],
    isError: true as const,
  };
}
