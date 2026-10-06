import type { RuntimeConfig } from "@vibeeasy/config";
import type { CandidateHealth } from "./health.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";
import { publicationBytes } from "./publication.js";

export interface CandidateDispatcher {
  get(candidate: string): { fetch(request: Request): Promise<Response> };
}

// App-standard protocol safety cap, independent of customer source/output quotas.
const maxHealthBytes = 1024;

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
    rejectAbort(new Error("candidate_health_timeout"));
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
  const abort = () => rejectReady(new Error("candidate_health_timeout"));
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
    while (!signal.aborted) {
      const controller = new AbortController();
      const attemptSignal = AbortSignal.any([signal, controller.signal]);
      const timer = setTimeout(
        () => controller.abort(),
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
        try {
          if (
            response.status === 200 &&
            response.headers.get("content-type")?.split(";", 1)[0]?.trim() ===
              "application/json"
          ) {
            const bytes = await publicationBytes(
              response.body,
              maxHealthBytes,
              attemptSignal,
            );
            const value: unknown = JSON.parse(
              new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
                bytes,
              ),
            );
            if (
              value &&
              typeof value === "object" &&
              "status" in value &&
              value.status === "ok" &&
              Object.keys(value).length === 1
            ) {
              attemptSignal.throwIfAborted();
              return;
            }
          }
        } finally {
          void response.body?.cancel().catch(() => {});
        }
      } catch {
        // No response body or raw customer/provider exception enters diagnostics.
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
    throw new DeploymentPhaseFailure(
      "safe",
      new Error("candidate_health_unavailable"),
    );
  }
}
