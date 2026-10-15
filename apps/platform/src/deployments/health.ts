import type { RuntimeConfig } from "@vibeeasy/config";
import type { DeploymentPublisher } from "./publisher.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";

/** Read-only application health. No source, provider credentials or caller headers. */
export interface CandidateHealth {
  verify(candidate: string, signal: AbortSignal): Promise<void>;
}

/** Owned signal provenance; health and its phase execute in the same Worker. */
export class CandidateHealthDeadline extends Error {
  constructor() {
    super("Candidate health overall deadline exhausted");
  }
}

export function productionHealthPhase(
  publisher: Pick<DeploymentPublisher, "verifiedCandidate">,
  health: CandidateHealth,
  runtime: RuntimeConfig["deployments"],
): DeploymentPhase {
  const verify = async (context: DeploymentPhaseContext) => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new CandidateHealthDeadline()),
      runtime.healthTimeoutMs,
    );
    try {
      const candidate = await publisher.verifiedCandidate(
        context,
        controller.signal,
      );
      await health.verify(candidate, controller.signal);
      controller.signal.throwIfAborted();
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    execute: verify,
    // GET health is read-only; process loss never proves it passed.
    reconcile: async () => "retry_safe",
  };
}
