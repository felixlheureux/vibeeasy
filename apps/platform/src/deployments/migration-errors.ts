import { VibeEasyError } from "../errors.js";

/** Safe deployment-owned classification; never retains SQL/provider output. */
export function migrationFailure(reason: string): VibeEasyError {
  return new VibeEasyError("deployment.failed", {
    cause: new Error(`production_${reason}`),
    diagnostic: {
      phase: "production_migrations",
      provider_failure_kind: reason,
    },
  });
}
