import { VibeEasyError } from "../errors.js";

/** Deployment classification; native SQL/provider output is projected before RPC. */
export function migrationFailure(
  reason: string,
  cause?: unknown,
): VibeEasyError {
  return new VibeEasyError("deployment.failed", {
    cause: cause ?? new Error(`production_${reason}`),
    diagnostic: {
      phase: "production_migrations",
      provider_failure_kind: reason,
    },
  });
}
