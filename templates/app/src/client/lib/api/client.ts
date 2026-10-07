import type { z } from "zod";
import {
  type ApiErrorCode,
  ApiErrorSchema,
} from "../../../shared/contracts/errors";

const messages: Record<ApiErrorCode, string> = {
  unauthenticated: "Sign in to continue.",
  invalid_input: "Check your note and try again.",
  server_error: "The server could not complete the request.",
  not_found: "The requested resource was not found.",
};
export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode | "invalid_response" | "network_error",
    message: string,
  ) {
    super(message);
  }
}

// Enforce byte bounds while reading, including chunked bodies without Content-Length.
async function readJson(response: Response, limit: number): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader)
    throw new ApiError(
      "invalid_response",
      "The server returned an invalid response.",
    );
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit)
        throw new ApiError(
          "invalid_response",
          "The server returned an invalid response.",
        );
      chunks.push(value);
    }
  } catch {
    throw new ApiError(
      "invalid_response",
      "The server returned an invalid response.",
    );
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ApiError(
      "invalid_response",
      "The server returned an invalid response.",
    );
  }
}

export async function apiRequest<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError("network_error", "Could not reach the server.");
  }
  if (!response.ok) {
    let code: ApiErrorCode | undefined;
    try {
      const parsed = ApiErrorSchema.safeParse(await readJson(response, 4096));
      if (parsed.success) code = parsed.data.error.code;
    } catch {
      /* Never show untrusted response bodies or parser errors. */
    }
    throw new ApiError(
      code ?? "server_error",
      messages[code ?? "server_error"],
    );
  }
  if (
    response.headers.get("Content-Type")?.split(";")[0].trim() !==
    "application/json"
  ) {
    await response.body?.cancel();
    throw new ApiError(
      "invalid_response",
      "The server returned an invalid response.",
    );
  }
  const parsed = schema.safeParse(await readJson(response, 256 * 1024));
  if (!parsed.success)
    throw new ApiError(
      "invalid_response",
      "The server returned an invalid response.",
    );
  return parsed.data;
}
