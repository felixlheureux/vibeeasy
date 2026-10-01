import { ProblemDetailsSchema, type ProblemDetails } from "@vibeeasy/contracts";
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

function sameOriginPath(path: string): void {
  if (!path.startsWith("/api/") || path.startsWith("//") || path.includes("\\"))
    throw new TypeError("API path must be same-origin");
}

async function readJson(response: Response): Promise<unknown> {
  if (!/^application\/(?:json|problem\+json)(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""))
    throw new ContractFailure();
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ContractFailure();
  }
}

// Task 160 will generalize this transport for product endpoints and canonical errors.
export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  sameOriginPath(path);
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError"))
      throw error;
    throw new NetworkFailure();
  }
  if (!response.ok) {
    // A malformed error remains a safe HTTP failure; never expose its body.
    const body = await readJson(response).catch(() => null);
    const parsed = ProblemDetailsSchema.safeParse(body);
    if (parsed.success && parsed.data.status === response.status)
      throw new ApiFailure(parsed.data);
    throw new HttpFailure(response.status);
  }
  if (response.status === 204) throw new ContractFailure();
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) throw new ContractFailure();
  signal?.throwIfAborted();
  return parsed.data;
}
