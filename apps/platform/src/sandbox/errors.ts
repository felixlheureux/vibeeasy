import {
  ContainerUnavailableError,
  OperationInterruptedError,
  RPCTransportError,
  RuntimeIdentityInactiveError,
  StaleProcessHandleError,
} from "@cloudflare/sandbox/errors";

export type SandboxFailure =
  | { kind: "not_started"; retryAfterMs?: number }
  | { kind: "outcome_unknown" }
  | { kind: "stale_runtime" }
  | { kind: "other" };

/** Only SDK-defined categorical reasons may enter diagnostic telemetry. */
export function containerUnavailableReason(error: unknown) {
  const reason = (error as { context?: { reason?: unknown } })?.context?.reason;
  switch (reason) {
    case "container_starting":
    case "container_unhealthy":
    case "container_replaced":
    case "rpc_upgrade_failed":
      return reason;
    default:
      return undefined;
  }
}

/** Keep preview-SDK error classes inside the Cloudflare adapter boundary. */
export function classifySandboxFailure(error: unknown): SandboxFailure {
  const name = (error as { name?: string })?.name;
  if (
    error instanceof ContainerUnavailableError ||
    name === "ContainerUnavailableError"
  ) {
    const retryAfterMs = (error as { context?: { retryAfterMs?: number } })
      ?.context?.retryAfterMs;
    return retryAfterMs === undefined
      ? { kind: "not_started" }
      : { kind: "not_started", retryAfterMs };
  }
  if (
    error instanceof OperationInterruptedError ||
    error instanceof RPCTransportError ||
    name === "OperationInterruptedError" ||
    name === "RPCTransportError"
  ) {
    return { kind: "outcome_unknown" };
  }
  if (
    error instanceof RuntimeIdentityInactiveError ||
    error instanceof StaleProcessHandleError ||
    name === "RuntimeIdentityInactiveError" ||
    name === "StaleProcessHandleError"
  ) {
    return { kind: "stale_runtime" };
  }
  return { kind: "other" };
}

export async function retryPreparation<T>(
  action: () => Promise<T>,
  options: {
    attempts?: number;
    wait?: (ms: number) => Promise<void>;
    hasTimeFor?: (ms: number) => boolean;
    minHeadroomMs?: number;
    onAttempt?: (attempt: number) => void;
  } = {},
): Promise<T> {
  const attempts = options.attempts ?? 4;
  const wait =
    options.wait ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; ; attempt++) {
    options.onAttempt?.(attempt);
    try {
      return await action();
    } catch (error) {
      const failure = classifySandboxFailure(error);
      if (failure.kind !== "not_started" || attempt >= attempts) throw error;
      const delayMs =
        failure.retryAfterMs ?? Math.min(250 * 2 ** (attempt - 1), 2_000);
      if (
        !Number.isFinite(delayMs) ||
        delayMs < 0 ||
        (options.hasTimeFor &&
          !options.hasTimeFor(delayMs + (options.minHeadroomMs ?? 1_000)))
      )
        throw error;
      await wait(delayMs);
    }
  }
}
