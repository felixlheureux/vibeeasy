import { type ErrorCode, errors } from "@vibeeasy/protocol";

export class VibeEasyError extends Error {
  readonly definition;

  get status(): number {
    return this.definition.status;
  }

  constructor(
    readonly code: ErrorCode,
    options?: { cause?: unknown },
  ) {
    super(errors[code].detail, options);
    this.name = "VibeEasyError";
    this.definition = errors[code];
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
