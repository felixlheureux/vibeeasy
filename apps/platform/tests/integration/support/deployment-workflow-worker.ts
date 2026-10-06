import type { WorkflowStepConfig } from "cloudflare:workers";
import type { Database } from "@vibeeasy/db";
import {
  DeploymentPhaseFailure,
  type DeploymentPhases,
  deploymentStepKeys,
} from "../../../src/deployments/service.js";
import { DeploymentWorkflow } from "../../../src/deployments/workflow.js";
import type { Env } from "../../../src/env.js";
import { activationReceipt } from "./activation-receipt.js";

/** Actual production receiver/runner/service; only phase-provider capabilities are fake. */
export class DeploymentProof extends DeploymentWorkflow {
  protected override admissionConfig(): WorkflowStepConfig {
    return {
      ...super.admissionConfig(),
      retries: { limit: 2, delay: 100, backoff: "constant" },
    };
  }
  protected override stepConfig(): WorkflowStepConfig {
    const automatic =
      (this.env as Env & { AUTOMATIC_RETRY: string }).AUTOMATIC_RETRY === "yes";
    return {
      ...super.stepConfig(),
      retries: { limit: automatic ? 1 : 0, delay: 1 },
    };
  }
  protected override phases(
    db: Database,
    deploymentId: string,
  ): DeploymentPhases {
    const binding = (this.env as Env & { PHASES: Fetcher }).PHASES;
    return Object.fromEntries(
      deploymentStepKeys.map((key) => [
        key,
        {
          execute: async (
            context: import("../../../src/deployments/service.js").DeploymentPhaseContext,
          ) => {
            const result = await binding.fetch(
              `https://phase.invalid/${deploymentId}/${key}/execute`,
            );
            if (result.status === 409)
              throw new DeploymentPhaseFailure(
                "safe",
                new Error("controlled_settled_failure"),
              );
            if (!result.ok) throw new Error("controlled_unknown_outcome");
            if (key === "activate") await activationReceipt(db, context);
          },
          reconcile: async () => {
            const result = await binding.fetch(
              `https://phase.invalid/${deploymentId}/${key}/inspect`,
            );
            return result.status === 200 ? "succeeded" : "unknown";
          },
        },
      ]),
    );
  }
}
export default { fetch: () => new Response("Not Found", { status: 404 }) };
