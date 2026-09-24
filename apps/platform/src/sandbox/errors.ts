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
  options: { attempts?: number; wait?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const attempts = options.attempts ?? 4;
  const wait =
    options.wait ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const failure = classifySandboxFailure(error);
      if (failure.kind !== "not_started" || attempt >= attempts) throw error;
      await wait(
        failure.retryAfterMs ?? Math.min(250 * 2 ** (attempt - 1), 2_000),
      );
    }
  }
}
