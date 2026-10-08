import { type ProblemDetails, ProblemDetailsSchema } from "@vibeeasy/contracts";
import type { z } from "zod";

export class ApiFailure extends Error {
  constructor(readonly problem: ProblemDetails) {
    super(problem.title);
  }
}

export class HttpFailure extends Error {
  constructor(readonly status: number) {
    super("Request failed");
  }
}

export class NetworkFailure extends Error {
  constructor() {
    super("Connection unavailable");
  }
}

export class ContractFailure extends Error {
  constructor() {
    super("Unexpected server response");
  }
}

export class RequestCancelled extends Error {
  constructor() {
    super("Request cancelled");
  }
}

/** A POST may have committed even if the browser did not receive its result. */
export class MutationOutcomeUnknown extends Error {
  readonly retry = "inspect_first";
  constructor() {
    super(
      "The request outcome is unknown. Inspect current state before retrying.",
    );
  }
}

function mutationFailure(error: unknown): never {
  if (
    error instanceof NetworkFailure ||
    error instanceof ContractFailure ||
    (error instanceof HttpFailure && error.status >= 500) ||
    error instanceof RequestCancelled
  )
    throw new MutationOutcomeUnknown();
  throw error;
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
    throw new ContractFailure();
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw new RequestCancelled();
    throw new ContractFailure();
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
      throw new RequestCancelled();
    throw new NetworkFailure();
  }
  if (signal?.aborted) throw new RequestCancelled();
  if (!response.ok) {
    // A malformed error remains a safe HTTP failure; never expose its body.
    let body: unknown;
    try {
      body = await readJson(response);
    } catch (error) {
      if (error instanceof RequestCancelled || signal?.aborted)
        throw new RequestCancelled();
      body = null;
    }
    const parsed = ProblemDetailsSchema.safeParse(body);
    if (parsed.success && parsed.data.status === response.status)
      throw new ApiFailure(parsed.data);
    throw new HttpFailure(response.status);
  }
  return response;
}

async function validatedJson<T>(
  response: Response,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) throw new RequestCancelled();
  if (response.status === 204) throw new ContractFailure();
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) throw new ContractFailure();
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
    if (response.status !== 204) throw new ContractFailure();
    if (signal?.aborted) throw new RequestCancelled();
  } catch (error) {
    mutationFailure(error);
  }
}

/** Credential operations acknowledge success without returning credential-bearing JSON. */
export async function postJsonOrNoContent<I, O>(
  path: string,
  input: I,
  inputSchema: z.ZodType<I>,
  outputSchema: z.ZodType<O>,
  signal: AbortSignal,
): Promise<O | undefined> {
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
    if (signal.aborted) throw new RequestCancelled();
    if (response.status === 204) return undefined;
    return await validatedJson(response, outputSchema, signal);
  } catch (error) {
    mutationFailure(error);
  }
}
