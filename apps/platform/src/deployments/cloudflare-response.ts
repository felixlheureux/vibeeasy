import { z } from "zod";
import {
  enrichError,
  privateDiagnosticText,
  projectPrivateError,
} from "../errors.js";

function text(value: string, secrets: readonly string[], bytes = 2048) {
  for (const secret of secrets)
    if (secret) value = value.split(secret).join("[REDACTED]");
  const marker = " [diagnostic text truncated]";
  const selected = privateDiagnosticText(value, bytes - marker.length);
  return selected.text + (selected.truncation ? marker : "");
}

/** Copy only the existing selected graph; requests/provider objects never enter it. */
export function cloudflareCause(
  error: unknown,
  secrets: readonly string[],
  phase: string,
  response?: Response,
): Error {
  const projected = projectPrivateError(error, secrets);
  const copies = new Map<number, Error>([[0, projected.exception]]);
  for (const node of projected.evidence.nodes) {
    const parent =
      node.parent === undefined ? undefined : copies.get(node.parent);
    const child =
      node.id === 0
        ? projected.exception
        : node.relation === "cause"
          ? parent?.cause
          : parent instanceof AggregateError
            ? parent.errors[node.index ?? 0]
            : undefined;
    if (!(child instanceof Error)) continue;
    copies.set(node.id, child);
    child.message = text(child.message, secrets);
    child.name = text(child.name, secrets, 128);
    if (child.stack) child.stack = text(child.stack, secrets, 16384);
    if (node.fields)
      for (const [key, value] of Object.entries(node.fields))
        Object.assign(child, {
          [key]: typeof value === "string" ? text(value, secrets) : value,
        });
  }
  if (response) {
    Object.assign(projected.exception, { status: response.status });
    const ray = response.headers.get("cf-ray");
    if (ray && /^[a-f0-9]{16}(?:-[a-z]{3})?$/i.test(ray))
      Object.assign(projected.exception, { provider_request_id: ray });
  }
  if (projected.evidence.incomplete)
    projected.exception.message = text(
      `[partial diagnostic graph] ${projected.exception.message}`,
      secrets,
    );
  return enrichError(projected.exception, { phase });
}

/** One existing absolute request budget also bounds stream reads and cleanup. */
async function wait<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  let abort = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([promise, cancelled]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

export async function cloudflareBytes(
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!response.body)
    throw enrichError(new Error("Cloudflare response body is missing"), {
      phase: "cloudflare.response_read",
    });
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let failure: unknown;
  let failed = false;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await wait(reader.read(), signal);
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes)
        throw new Error("Cloudflare response byte limit exceeded");
      chunks.push(value);
    }
  } catch (error) {
    failed = true;
    failure = enrichError(error, { phase: "cloudflare.response_read" });
  }
  try {
    await wait(reader.cancel(), signal);
  } catch (error) {
    if (!failed || error !== failure) {
      const cleanup = enrichError(error, {
        phase: "cloudflare.response_cleanup",
      });
      failure = failed
        ? new AggregateError(
            [failure, cleanup],
            "Cloudflare response read and cleanup failed",
            { cause: failure },
          )
        : cleanup;
      failed = true;
    }
  } finally {
    reader.releaseLock();
  }
  if (failed) {
    if (failure instanceof Error) {
      Object.assign(failure, { status: response.status });
      const ray = response.headers.get("cf-ray");
      if (ray && /^[a-f0-9]{16}(?:-[a-z]{3})?$/i.test(ray))
        Object.assign(failure, { provider_request_id: ray });
    }
    throw failure;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function cloudflareJson(
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
): Promise<unknown> {
  const bytes = await cloudflareBytes(response, maxBytes, signal);
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
    );
  } catch (error) {
    // Native JSON parser messages can quote arbitrary response data. Preserve
    // its type and source frames with an owned explanation, never that excerpt.
    const copy = projectPrivateError(error).exception;
    copy.message = "Cloudflare response JSON is malformed";
    if (copy.stack)
      copy.stack = `${copy.name}: ${copy.message}\n${copy.stack
        .split("\n")
        .filter((line) => /^\s+at /.test(line))
        .join("\n")}`;
    throw enrichError(copy, { phase: "cloudflare.response_parse" });
  }
}

const providerError = z.object({
  code: z.number().int().min(1000).max(Number.MAX_SAFE_INTEGER),
  message: z.string(),
});
export async function cloudflareHttpFailure(
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
  secrets: readonly string[],
): Promise<Error> {
  const ray = response.headers.get("cf-ray");
  const requestId =
    ray && /^[a-f0-9]{16}(?:-[a-z]{3})?$/i.test(ray) ? ray : undefined;
  const primary = Object.assign(
    new Error(
      `Cloudflare API returned HTTP ${response.status}${requestId ? "" : " (request identity absent)"}`,
    ),
    {
      status: response.status,
      ...(requestId ? { provider_request_id: requestId } : {}),
    },
  );
  enrichError(primary, { phase: "cloudflare.http", provider: "cloudflare" });
  try {
    const value = await cloudflareJson(response, maxBytes, signal);
    const parsed = z.object({ errors: z.array(z.unknown()) }).safeParse(value);
    if (!parsed.success || !parsed.data.errors.length)
      throw new Error(
        "Cloudflare error envelope has no validated reason (partial evidence)",
      );
    const errors = parsed.data.errors.slice(0, 4).map((value) => {
      const parsed = providerError.safeParse(value);
      if (!parsed.success)
        return new Error(
          "Cloudflare error reason is invalid (partial evidence)",
        );
      return Object.assign(new Error(text(parsed.data.message, secrets)), {
        code: parsed.data.code,
        status: response.status,
      });
    });
    if (parsed.data.errors.length > 4)
      errors.push(
        new Error(
          "Additional Cloudflare error reasons omitted (partial evidence)",
        ),
      );
    primary.cause =
      errors.length === 1
        ? errors[0]
        : new AggregateError(errors, "Cloudflare provider rejection reasons");
  } catch (error) {
    primary.cause = cloudflareCause(
      error,
      secrets,
      "cloudflare.response_evidence",
    );
  }
  return primary;
}
