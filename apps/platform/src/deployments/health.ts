import type { RuntimeConfig } from "@vibeeasy/config";
import type { DeploymentPublisher } from "./publisher.js";
import type { DeploymentPhase, DeploymentPhaseContext } from "./service.js";

/** Read-only application health. No source, provider credentials or caller headers. */
export interface CandidateHealth {
  verify(candidate: string, signal: AbortSignal): Promise<void>;
}

export function productionHealthPhase(
  publisher: Pick<DeploymentPublisher, "verifiedCandidate">,
  health: CandidateHealth,
  runtime: RuntimeConfig["deployments"],
): DeploymentPhase {
  const verify = async (context: DeploymentPhaseContext) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), runtime.healthTimeoutMs);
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
