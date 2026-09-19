/**
 * Computes a canonical, deterministic command fingerprint.
 * This represents the exact intent of a generation command, allowing the bridge to:
 * 1. Safely identify idempotent retries (identical generation and fingerprint).
 * 2. Reject conflicting commands issued at the same generation (identical generation, different fingerprint).
 */
export function computeFingerprint(
  command: string,
  params: {
    revisionId?: string | null;
    digest?: string | null;
  }
): string {
  const rev = params.revisionId || "";
  const digest = params.digest || "";
  return `cmd=${command}:rev=${rev}:digest=${digest}`;
}
