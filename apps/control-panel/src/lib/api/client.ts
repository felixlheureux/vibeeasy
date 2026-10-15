import { type ProblemDetails, ProblemDetailsSchema } from "@vibeeasy/contracts";
import type { ZodError, z } from "zod";

export type ApiFailureContext = {
  stage:
    | "response.content_type"
    | "response.decode"
    | "response.schema"
    | "response.status"
    | "response.identity";
  status?: number;
  request_id?: string;
  operation_id?: string;
  issues?: readonly { code: string; path: string }[];
};

/** Only schema-owned field names are diagnostic text; dynamic record keys are private. */
const ISSUE_FIELDS = new Set([
  "id",
  "object",
  "name",
  "slug",
  "authenticated",
  "accountScope",
  "email",
  "data",
  "has_more",
  "next_cursor",
  "url",
  "database_enabled",
  "archived_at",
  "created_at",
  "updated_at",
  "templates",
  "key",
  "title",
  "description",
  "status",
  "code",
  "retry",
  "next_action",
  "detail",
  "type",
]);
export function outputIssues(error: ZodError) {
  return error.issues.slice(0, 8).map((issue) => ({
    code: issue.code,
    path: issue.path
      .slice(0, 8)
      .map((part) =>
        typeof part === "number"
          ? "[]"
          : typeof part === "string" && ISSUE_FIELDS.has(part)
            ? part
            : "[field]",
      )
      .join("."),
  }));
}
function responseContext(
  response: Response,
  stage: ApiFailureContext["stage"],
): ApiFailureContext {
  const request = response.headers.get("Request-Id"),
    operation = response.headers.get("Operation-Id");
  return {
    stage,
    status: response.status,
    ...(request && /^req_[a-zA-Z0-9_.:-]{1,124}$/.test(request)
      ? { request_id: request }
      : {}),
    ...(operation &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(operation)
      ? { operation_id: operation }
      : {}),
  };
}
export class ApiFailure extends Error {
  constructor(
    readonly problem: ProblemDetails,
    options?: ErrorOptions,
  ) {
    super(problem.title, options);
  }
}
export class HttpFailure extends Error {
  constructor(
    readonly status: number,
    options?: ErrorOptions,
    readonly context?: ApiFailureContext,
  ) {
    super("Request failed", options);
  }
}
export class NetworkFailure extends Error {
  constructor(
    cause?: unknown,
    readonly stage: "request.transport" | "response.read" = "request.transport",
  ) {
    super("Connection unavailable", { cause });
  }
}
export class ContractFailure extends Error {
  constructor(
    readonly context: ApiFailureContext = { stage: "response.schema" },
    options?: ErrorOptions,
  ) {
    super("Unexpected server response", options);
    this.name = "ContractFailure";
  }
}
export class RequestCancelled extends Error {
  constructor(cause?: unknown) {
    super("Request cancelled", { cause });
  }
}
/** A POST may have committed even if the browser did not receive its result. */
export class MutationOutcomeUnknown extends Error {
  readonly retry = "inspect_first";
  constructor(cause?: unknown) {
    super(
      "The request outcome is unknown. Inspect current state before retrying.",
      { cause },
    );
    this.name = "MutationOutcomeUnknown";
  }
}
function mutationFailure(error: unknown): never {
  if (
    error instanceof NetworkFailure ||
    error instanceof ContractFailure ||
    (error instanceof HttpFailure && error.status >= 500) ||
    error instanceof RequestCancelled
  )
    throw new MutationOutcomeUnknown(error);
  throw error;
}
/** Browser-owned contract defects only; expected transport/server outcomes stay quiet. */
export function clientContractDefect(
  error: unknown,
): ContractFailure | undefined {
  for (let depth = 0; depth < 8; depth++) {
    if (error instanceof ContractFailure) return error;
    if (
      error instanceof MutationOutcomeUnknown ||
      (error instanceof HttpFailure && error.status >= 500)
    )
      error = error.cause;
    else return undefined;
  }
  return undefined;
}

function sameOriginPath(path: string): void {
  if (!path.startsWith("/api/") || path.startsWith("//") || path.includes("\\"))
    throw new TypeError("API path must be same-origin");
}

async function readJson(response: Response): Promise<unknown> {
  if (
    !/^application\/(?:json|problem\+json)(?:\s*;|$)/i.test(
      response.headers.get("content-type") ?? "",
    )
  )
    throw new ContractFailure(
      responseContext(response, "response.content_type"),
    );
  let body: string;
  try {
    body = await response.text();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw new RequestCancelled(error);
    throw new NetworkFailure(error, "response.read");
  }
  try {
    return JSON.parse(body);
  } catch (error) {
    throw new ContractFailure(responseContext(response, "response.decode"), {
      cause: error,
    });
  }
}

async function exchange(
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<Response> {
  sameOriginPath(path);
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof DOMException && error.name === "AbortError")
    )
      throw new RequestCancelled(error);
    throw new NetworkFailure(error);
  }
  if (signal?.aborted) throw new RequestCancelled();
  if (!response.ok) {
    // A malformed error remains a safe HTTP failure; never expose its body.
    let body: unknown;
    let decodeCause: unknown;
    try {
      body = await readJson(response);
    } catch (error) {
      if (error instanceof RequestCancelled || signal?.aborted)
        throw new RequestCancelled();
      decodeCause = error;
      body = null;
    }
    const parsed = ProblemDetailsSchema.safeParse(body);
    if (parsed.success && parsed.data.status === response.status)
      throw new ApiFailure(parsed.data);
    throw new HttpFailure(
      response.status,
      {
        cause:
          decodeCause ??
          new ContractFailure(
            {
              ...responseContext(response, "response.schema"),
              ...(!parsed.success
                ? { issues: outputIssues(parsed.error) }
                : {}),
            },
            { cause: !parsed.success ? parsed.error : undefined },
          ),
      },
      responseContext(response, "response.status"),
    );
  }
  return response;
}

async function validatedJson<T>(
  response: Response,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) throw new RequestCancelled();
  if (response.status === 204)
    throw new ContractFailure(responseContext(response, "response.status"));
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success)
    throw new ContractFailure(
      {
        ...responseContext(response, "response.schema"),
        issues: outputIssues(parsed.error),
      },
      { cause: parsed.error },
    );
  if (signal?.aborted) throw new RequestCancelled();
  return parsed.data;
}

export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  return validatedJson(await exchange(path, {}, signal), schema, signal);
}

/** Private binary reads share the same credential/error/cancellation boundary. */
export function getStream(path: string, signal: AbortSignal) {
  return exchange(
    path,
    { headers: { Accept: "application/octet-stream" } },
    signal,
  );
}

/** Feature API modules select canonical input and output schemas. */
export async function postJson<I, O>(
  path: string,
  input: I,
  inputSchema: z.ZodType<I>,
  outputSchema: z.ZodType<O>,
  signal?: AbortSignal,
): Promise<O> {
  const body = JSON.stringify(inputSchema.parse(input));
  try {
    const response = await exchange(
      path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      },
      signal,
    );
    return await validatedJson(response, outputSchema, signal);
  } catch (error) {
    mutationFailure(error);
  }
}

/** Explicit no-content expectation for endpoints whose contract returns 204. */
export async function postNoContent<I>(
  path: string,
  input: I,
  inputSchema: z.ZodType<I>,
  signal?: AbortSignal,
): Promise<void> {
  const body = JSON.stringify(inputSchema.parse(input));
  try {
    const response = await exchange(
      path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      },
      signal,
    );
    if (response.status !== 204)
      throw new ContractFailure(responseContext(response, "response.status"));
    if (signal?.aborted) throw new RequestCancelled();
  } catch (error) {
    mutationFailure(error);
  }
}
