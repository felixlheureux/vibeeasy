import type { WorkflowStepConfig } from "cloudflare:workers";
import { formatDeploymentId } from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import {
  DeploymentPhaseFailure,
  type DeploymentPhases,
  deploymentStepKeys,
} from "../../../src/deployments/service.js";
import { DeploymentWorkflow } from "../../../src/deployments/workflow.js";
import type { Env } from "../../../src/env.js";
import {
  requestTelemetry,
  type Telemetry,
} from "../../../src/observability.js";
import { activationReceipt } from "./activation-receipt.js";

/** Actual production receiver/runner/service; only phase-provider capabilities are fake. */
export class DeploymentProof extends DeploymentWorkflow {
  protected override telemetry(operationId: string): Telemetry {
    const binding = (this.env as Env & { PHASES: Fetcher }).PHASES;
    return requestTelemetry(
      this.env,
      undefined,
      operationId,
      {
        log: () => {},
        warn: (record) =>
          this.ctx.waitUntil(
            binding.fetch("https://phase.invalid/diagnostic", {
              method: "POST",
              body: JSON.stringify(record),
            }),
          ),
        error: (record) =>
          this.ctx.waitUntil(
            binding.fetch("https://phase.invalid/diagnostic", {
              method: "POST",
              body: JSON.stringify(record),
            }),
          ),
      },
      this.ctx,
    ).child({ deployment_id: formatDeploymentId(operationId) });
  }
  private databaseScopes = 0;
  protected override withDatabase<T>(
    action: (db: Database) => Promise<T>,
    telemetry?: Telemetry,
    reportCleanup?: (cause: unknown) => void,
  ): Promise<T> {
    const scope = ++this.databaseScopes;
    const faults = (this.env as Env & { FAULT: string }).FAULT;
    return super.withDatabase(
      async function proofAction(db) {
        if (
          faults?.includes("cleanup") &&
          scope ===
            (faults === "provider_cleanup"
              ? 3
              : faults.startsWith("phase")
                ? 2
                : 1)
        ) {
          const end = db.$client.end.bind(db.$client);
          db.$client.end = async () => {
            await end();
            throw new Error("distinct_cleanup_close_rejection");
          };
        }
        if (
          (faults?.includes("admission") && scope === 1) ||
          (faults?.startsWith("phase") && scope === 2)
        )
          throw new TypeError(
            `distinct_${scope === 1 ? "admission" : "build"}_failure token=workflow-secret-canary`,
            { cause: new Error("distinct_nested_database_reason") },
          );
        return action(db);
      },
      telemetry,
      reportCleanup,
    );
  }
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
            if (result.status === 502)
              throw new Error("distinct_phase_inspection_failure");
            return result.status === 200 ? "succeeded" : "unknown";
          },
        },
      ]),
    );
  }
}
export default { fetch: () => new Response("Not Found", { status: 404 }) };
