import type { RuntimeConfig } from "@vibeeasy/config";
import {
  enrichError,
  getDiagnosticContext,
  projectPrivateError,
} from "../errors.js";
import { cloudflareCause } from "./cloudflare-response.js";
import { type CandidateHealth, CandidateHealthDeadline } from "./health.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

export interface CandidateDispatcher {
  get(candidate: string): { fetch(request: Request): Promise<Response> };
}

// App-standard protocol safety cap, independent of customer source/output quotas.
const maxHealthBytes = 1024;

function probeFailure(
  message: string,
  phase: string,
  status?: number,
  cause?: unknown,
) {
  return enrichError(
    Object.assign(new Error(message, { cause }), {
      phase,
      ...(status === undefined ? {} : { status }),
    }),
    { phase },
  );
}

async function settle<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  let abort = () => {};
  const aborted = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([pending, aborted]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** Health body/cancellation are owned here; customer text never supplies diagnostics. */
async function healthBytes(response: Response, signal: AbortSignal) {
  if (!response.body)
    throw probeFailure(
      "Candidate health body is missing",
      "health.body_read",
      response.status,
    );
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0,
    failure: unknown,
    failed = false;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { value, done } = await settle(reader.read(), signal);
      if (done) break;
      size += value.byteLength;
      if (size > maxHealthBytes)
        throw probeFailure(
          "Candidate health body exceeds 1024 bytes",
          "health.body_limit",
          response.status,
        );
      chunks.push(value);
    }
  } catch (error) {
    failure = error;
    failed = true;
  }
  try {
    await settle(reader.cancel(), signal);
  } catch (error) {
    if (!failed || failure !== error) {
      const cleanup = probeFailure(
        "Candidate health body cleanup failed",
        "health.cleanup",
        response.status,
        error,
      );
      failure = failed
        ? new AggregateError(
            [failure, cleanup],
            "Candidate health read and cleanup failed",
            { cause: failure },
          )
        : cleanup;
      failed = true;
    }
  } finally {
    reader.releaseLock();
  }
  if (failed) throw failure;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Abort bounds even a binding that does not propagate Request.signal. */
async function dispatchResponse(
  pending: Promise<Response>,
  signal: AbortSignal,
): Promise<Response> {
  let abandoned = false;
  let rejectAbort: (reason: Error) => void = () => {};
  const abort = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  const onAbort = () => {
    abandoned = true;
    rejectAbort(
      probeFailure(
        "Candidate health dispatch was aborted; late-response cleanup is unobserved",
        "health.dispatch_wait",
        undefined,
        signal.reason,
      ),
    );
  };
  signal.addEventListener("abort", onAbort, { once: true });
  const response = pending.then((value) => {
    if (abandoned) void value.body?.cancel().catch(() => {});
    return value;
  });
  try {
    if (signal.aborted) onAbort();
    return await Promise.race([response, abort]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

async function backoff(ms: number, signal: AbortSignal) {
  let resolveReady: () => void = () => {};
  let rejectReady: (reason: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const timer = setTimeout(() => resolveReady(), ms);
  const abort = () =>
    rejectReady(
      probeFailure(
        "Candidate health backoff was aborted",
        "health.backoff",
        undefined,
        signal.reason,
      ),
    );
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    await ready;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

export class CloudflareCandidateHealth implements CandidateHealth {
  constructor(
    private readonly dispatcher: CandidateDispatcher,
    private readonly runtime: RuntimeConfig["deployments"],
  ) {
    if (!dispatcher)
      throw new DeploymentPhaseFailure(
        "never",
        new Error("candidate_health_dispatcher_unconfigured"),
      );
  }

  async verify(candidate: string, signal: AbortSignal): Promise<void> {
    const started = Date.now();
    let attempts = 0;
    let first: Error | undefined, last: Error | undefined;
    while (!signal.aborted) {
      attempts++;
      let stage = "dispatch";
      let status: number | undefined;
      const controller = new AbortController();
      const attemptSignal = AbortSignal.any([signal, controller.signal]);
      const timer = setTimeout(
        () =>
          controller.abort(
            probeFailure(
              "Candidate health attempt deadline exhausted",
              "health.attempt_timeout",
            ),
          ),
        this.runtime.healthRequestTimeoutMs,
      );
      try {
        const response = await dispatchResponse(
          this.dispatcher.get(candidate).fetch(
            new Request("https://candidate.internal/health", {
              method: "GET",
              redirect: "manual",
              headers: {
                Accept: "application/json",
                "Cache-Control": "no-store",
              },
              signal: attemptSignal,
            }),
          ),
          attemptSignal,
        );
        status = response.status;
        let failure: unknown,
          failed = false,
          ready = false;
        try {
          stage = "status";
          if (response.status !== 200)
            throw probeFailure(
              `Candidate health returned HTTP ${response.status}`,
              "health.status",
              status,
            );
          stage = "content_type";
          if (
            response.headers.get("content-type")?.split(";", 1)[0]?.trim() !==
            "application/json"
          )
            throw probeFailure(
              "Candidate health content type is not application/json",
              "health.content_type",
              status,
            );
          stage = "body_read";
          const bytes = await healthBytes(response, attemptSignal);
          stage = "json_parse";
          let value: unknown;
          try {
            value = JSON.parse(
              new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
                bytes,
              ),
            );
          } catch (error) {
            const copy = projectPrivateError(error).exception;
            copy.message = "Candidate health JSON is malformed";
            if (copy.stack)
              copy.stack = `${copy.name}: ${copy.message}\n${copy.stack
                .split("\n")
                .filter((line) => /^\s+at /.test(line))
                .join("\n")}`;
            throw probeFailure(
              "Candidate health JSON validation failed",
              "health.json_parse",
              status,
              copy,
            );
          }
          stage = "schema";
          if (
            value &&
            typeof value === "object" &&
            "status" in value &&
            value.status === "ok" &&
            Object.keys(value).length === 1
          ) {
            attemptSignal.throwIfAborted();
            ready = true;
          }
          if (!ready)
            throw probeFailure(
              "Candidate health JSON does not match the exact status:ok contract",
              "health.schema",
              status,
            );
        } catch (error) {
          failure = error;
          failed = true;
        } finally {
          try {
            if (!response.body?.locked)
              await settle(
                response.body?.cancel() ?? Promise.resolve(),
                attemptSignal,
              );
          } catch (error) {
            if (!failed || error !== failure) {
              const cleanup = probeFailure(
                "Candidate health response cleanup failed",
                "health.cleanup",
                status,
                error,
              );
              failure = failed
                ? new AggregateError(
                    [failure, cleanup],
                    "Candidate health observation and cleanup failed",
                    { cause: failure },
                  )
                : cleanup;
              failed = true;
            }
          }
        }
        if (failed) throw failure;
        attemptSignal.throwIfAborted();
        if (ready) return;
      } catch (error) {
        const phase =
          controller.signal.aborted && !signal.aborted
            ? "health.attempt_timeout"
            : (getDiagnosticContext(error)?.phase ?? `health.${stage}`);
        const observed = cloudflareCause(
          error,
          ["https://candidate.internal/health"],
          phase,
        );
        Object.assign(observed, {
          phase,
          ...(status === undefined ? {} : { status }),
        });
        first ??= observed;
        last = observed;
      } finally {
        clearTimeout(timer);
      }
      try {
        await backoff(this.runtime.healthRetryDelayMs, signal);
      } catch {
        break;
      }
    }
    // App standard defines this GET as read-only; retry cannot publish or cut over.
    const deadline =
      signal.reason instanceof CandidateHealthDeadline ||
      (signal.reason instanceof DOMException &&
        signal.reason.name === "TimeoutError");
    const termination = probeFailure(
      deadline
        ? "Candidate health overall deadline exhausted"
        : "Candidate health caller cancellation",
      deadline ? "health.overall_deadline" : "health.cancellation",
      undefined,
      cloudflareCause(
        signal.reason,
        ["https://candidate.internal/health"],
        deadline ? "health.overall_deadline" : "health.cancellation",
      ),
    );
    const evidence = [
      termination,
      ...(first &&
      first !== last &&
      (first.message !== last?.message ||
        getDiagnosticContext(first)?.phase !==
          getDiagnosticContext(last)?.phase)
        ? [first]
        : []),
      ...(last ? [last] : []),
    ];
    throw enrichError(
      new DeploymentPhaseFailure(
        "safe",
        new AggregateError(
          evidence,
          `candidate_health_unavailable after ${attempts} attempts over ${Date.now() - started}ms`,
          { cause: termination },
        ),
      ),
      {
        phase: "candidate_health",
        attempt: attempts,
        phase_duration_ms: Date.now() - started,
      },
    );
  }
}
