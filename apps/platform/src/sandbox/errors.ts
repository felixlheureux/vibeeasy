import { SandboxFileError, SandboxProtocolError } from "@cloudflare/sandbox";

export type SandboxFailure =
  | { kind: "not_started"; retryAfterMs?: number }
  | { kind: "outcome_unknown" }
  | { kind: "stale_runtime" }
  | { kind: "other" };

/** Native RPC rejection or a thrown string cannot prove non-execution. */
export function classifySandboxFailure(error: unknown): SandboxFailure {
  if (SandboxFileError.is(error) || SandboxProtocolError.is(error))
    return { kind: "other" };
  return { kind: "outcome_unknown" };
}

/** Native transport has no documented categorical startup reason. */
export function containerUnavailableReason(_error: unknown): undefined {
  return undefined;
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
