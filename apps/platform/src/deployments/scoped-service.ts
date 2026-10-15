import {
  InspectDeploymentInputSchema,
  parseDeploymentId,
} from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import type { DatabaseScope } from "../database-scope.js";
import type { Env } from "../env.js";
import {
  type DiagnosticContext,
  enrichError,
  VibeEasyError,
} from "../errors.js";
import { requestTelemetry, type Telemetry } from "../observability.js";
import { WorkflowControl } from "../workflows/control.js";
import { createDeploymentPhases } from "./phase-composition.js";
import { DeploymentService } from "./service.js";

export type DeploymentApplicationService = Pick<
  DeploymentService,
  "production" | "inspect" | "history" | "retry" | "cancel"
>;

export function createScopedDeploymentService(
  withDatabase: DatabaseScope,
  appsDomain?: string,
  env?: Env,
  telemetry?: Telemetry,
): DeploymentApplicationService {
  const controlled = (
    db: Database,
    projectId: string,
    deploymentId: string,
    captureFailure: (cause: unknown, context: DiagnosticContext) => void,
  ) => {
    const parsed = InspectDeploymentInputSchema.safeParse({
      project_id: projectId,
      deployment_id: deploymentId,
    });
    if (!parsed.success) throw new VibeEasyError("request.validation_failed");
    return new DeploymentService(
      db,
      env
        ? createDeploymentPhases(
            db,
            env,
            parseDeploymentId(parsed.data.deployment_id),
          )
        : {},
      appsDomain,
      env
        ? new WorkflowControl(env.DEPLOYMENT_WORKFLOW, "deployment")
        : undefined,
      captureFailure,
    );
  };
  const invoke = async (
    method: "retry" | "cancel",
    args: Parameters<DeploymentService["retry"]>,
  ) => {
    const failures: { cause: unknown; context: DiagnosticContext }[] = [];
    let result!: Awaited<ReturnType<DeploymentService["retry"]>>;
    let failure: unknown,
      failed = false;
    try {
      result = await withDatabase((db) =>
        controlled(db, args[1], args[2], (cause, context) => {
          failures.push({ cause, context });
        })[method](...args),
      );
    } catch (error) {
      failure = error;
      failed = true;
    }
    // Capture after the scope closes, so a secondary DB cleanup failure belongs
    // to the same occurrence. A later transport throw shares this request cache.
    if (failures.length) {
      try {
        const causes = failures.map(({ cause, context }) =>
          enrichError(cause, context),
        );
        const expected =
          failure instanceof VibeEasyError &&
          failure.cause == null &&
          failure.definition.reporting === "expected";
        if (failed && !expected) causes.push(failure);
        const cause =
          causes.length === 1
            ? causes[0]
            : new AggregateError(
                causes,
                "deployment_control_reconciliation_failure",
                { cause: causes[0] },
              );
        (telemetry ?? requestTelemetry(env)).capture(
          enrichError(cause, {
            ...failures[0]?.context,
            provider_operation: method,
          }),
        );
      } catch {
        /* Diagnostic delivery cannot change durable control outcome. */
      }
    }
    if (failed) throw failure;
    return result;
  };
  return {
    production: (...args) =>
      withDatabase((db) =>
        new DeploymentService(db, {}, appsDomain).production(...args),
      ),
    inspect: (...args) =>
      withDatabase((db) => new DeploymentService(db).inspect(...args)),
    history: (...args) =>
      withDatabase((db) => new DeploymentService(db).history(...args)),
    retry: (...args) => invoke("retry", args),
    cancel: (...args) => invoke("cancel", args),
  };
}
