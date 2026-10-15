import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
  type WorkflowStepConfig,
} from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { formatDeploymentId } from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import { createDatabaseScope } from "../database-scope.js";
import { type Env, getRuntimeConfig } from "../env.js";
import { type DiagnosticContext, enrichError } from "../errors.js";
import { requestTelemetry, type Telemetry } from "../observability.js";
import {
  type WorkflowOperation,
  WorkflowOperationSchema,
  workflowInstanceId,
} from "../workflows/control.js";
import { createDeploymentPhases } from "./phase-composition.js";
import {
  type DeploymentPhases,
  DeploymentService,
  type DeploymentStepResult,
} from "./service.js";
import { runDeploymentWorkflow } from "./workflow-runner.js";

export class DeploymentWorkflow extends WorkflowEntrypoint<
  Env,
  WorkflowOperation
> {
  /** Cleanup cannot replace the error that made a mutation uncertain. */
  protected async withDatabase<T>(
    action: (db: Database) => Promise<T>,
    telemetry?: Telemetry,
    reportCleanup: (cause: unknown) => void = (cause) =>
      (telemetry ?? requestTelemetry(this.env)).capture(cause),
  ): Promise<T> {
    return createDatabaseScope(this.env, reportCleanup)(action);
  }
  protected telemetry(operationId: string): Telemetry {
    return requestTelemetry(
      this.env,
      undefined,
      operationId,
      undefined,
      this.ctx,
    ).child({ deployment_id: formatDeploymentId(operationId) });
  }
  protected phases(db: Database, deploymentId: string): DeploymentPhases {
    return createDeploymentPhases(db, this.env, deploymentId);
  }
  protected stepConfig(): WorkflowStepConfig {
    return {
      retries: { limit: 0, delay: "1 second" },
      timeout: getRuntimeConfig(this.env).deployments.deploymentTimeoutMs,
    };
  }
  protected admissionConfig(): WorkflowStepConfig {
    const runtime = getRuntimeConfig(this.env).deployments;
    return {
      retries: {
        limit: runtime.admissionRetryLimit,
        delay: runtime.admissionRetryDelayMs,
        backoff: "constant",
      },
      timeout: runtime.deploymentTimeoutMs,
    };
  }
  async run(event: WorkflowEvent<WorkflowOperation>, step: WorkflowStep) {
    const operation = WorkflowOperationSchema.safeParse(event.payload);
    if (
      !operation.success ||
      event.instanceId !==
        workflowInstanceId("deployment", operation.data.operationId)
    )
      throw new Error("workflow_operation_identity_invalid");
    const telemetry = this.telemetry(operation.data.operationId);
    const admission = await step.do(
      "admission",
      this.admissionConfig(),
      async () => {
        if (!this.env.HYPERDRIVE?.connectionString) {
          const cause = new Error("deployment_database_unavailable");
          telemetry.capture(enrichError(cause, { phase: "admission" }));
          const terminal = new NonRetryableError(
            "deployment_database_unavailable",
          );
          terminal.cause = cause;
          throw terminal;
        }
        let result: "ready" | "queued" | "stopped";
        try {
          result = await this.withDatabase(
            (db) =>
              new DeploymentService(db, {}).admit(operation.data.operationId),
            telemetry,
          );
        } catch (cause) {
          telemetry.capture(enrichError(cause, { phase: "admission" }));
          const terminal = new NonRetryableError(
            "deployment_admission_inspection_required",
          );
          terminal.cause = cause;
          throw terminal;
        }
        // Retry only known contention, never a failed/unknown mutation.
        if (result === "queued") throw new Error("deployment_project_busy");
        return result;
      },
    );
    if (admission === "stopped") return { status: "stopped" };
    return runDeploymentWorkflow(
      step,
      async (key) => {
        if (!this.env.HYPERDRIVE?.connectionString)
          throw new Error("deployment_database_unavailable");
        const failures: { cause: unknown; context: DiagnosticContext }[] = [];
        const cleanupFailures: unknown[] = [];
        let result: DeploymentStepResult;
        try {
          result = await this.withDatabase(
            (db) =>
              new DeploymentService(
                db,
                this.phases(db, operation.data.operationId),
                undefined,
                undefined,
                (cause, context) => {
                  failures.push({ cause, context });
                },
              ).runPhase(operation.data.operationId, key),
            telemetry,
            (cause) => cleanupFailures.push(cause),
          );
        } catch (cause) {
          // One occurrence can include a settled provider failure followed by
          // a failed local close. Capture both before the runner maps the throw.
          if (failures.length) {
            telemetry.capture(
              enrichError(
                new AggregateError(
                  [
                    ...failures.map((f) => enrichError(f.cause, f.context)),
                    cause,
                  ],
                  "deployment_phase_secondary_failure",
                  { cause },
                ),
                { ...failures[0]?.context, phase: key },
              ),
            );
          }
          throw cause;
        }
        if (failures.length || cleanupFailures.length) {
          const causes = [
            ...failures.map((failure) =>
              enrichError(failure.cause, failure.context),
            ),
            ...cleanupFailures,
          ];
          telemetry.capture(
            enrichError(
              causes.length === 1
                ? causes[0]
                : new AggregateError(
                    causes,
                    "deployment_phase_secondary_failure",
                    { cause: causes[0] },
                  ),
              { phase: key, ...failures[0]?.context },
            ),
          );
        }
        return result;
      },
      this.stepConfig(),
      (cause, key) => telemetry.capture(enrichError(cause, { phase: key })),
    );
  }
}
