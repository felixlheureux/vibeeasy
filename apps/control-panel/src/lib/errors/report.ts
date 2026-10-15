import { ZodError } from "zod";
import {
  ApiFailure,
  clientContractDefect,
  HttpFailure,
  MutationOutcomeUnknown,
  NetworkFailure,
  RequestCancelled,
} from "@/lib/api/client";
import { browserSentryConfig } from "@/lib/env";
import { createBrowserDefectReporter } from "./sentry";

export type UnexpectedErrorContext = {
  boundary: "app" | "route" | "query" | "mutation";
};
let reporter: ReturnType<typeof createBrowserDefectReporter> | undefined;
let initialized = false;
const seen = new WeakSet<object>();

/** Bootstrap only; local builds deliberately omit ingestion. Failure never blocks rendering. */
export function initializeBrowserReporting(): void {
  if (initialized) return;
  initialized = true;
  try {
    if (browserSentryConfig.dsn)
      reporter = createBrowserDefectReporter(
        browserSentryConfig,
        location.origin,
      );
  } catch {
    /* Reporting is independent of product startup. */
  }
}

/** The sole capture owner. Boundaries may observe the same exception more than once. */
export function reportUnexpectedError(
  error: unknown,
  context: UnexpectedErrorContext,
): void {
  try {
    if (
      !reporter ||
      error instanceof ApiFailure ||
      (error instanceof HttpFailure && !clientContractDefect(error)) ||
      error instanceof NetworkFailure ||
      (error instanceof MutationOutcomeUnknown &&
        !clientContractDefect(error)) ||
      error instanceof RequestCancelled ||
      error instanceof ZodError ||
      (error instanceof DOMException && error.name === "AbortError")
    )
      return;
    if (
      (typeof error === "object" && error !== null) ||
      typeof error === "function"
    ) {
      if (seen.has(error)) return;
      seen.add(error);
    }
    reporter.report(error, context);
  } catch {
    /* Never interfere with the original fallback/recovery. */
  }
}
