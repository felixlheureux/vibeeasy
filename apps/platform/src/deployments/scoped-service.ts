import {
  InspectDeploymentInputSchema,
  parseDeploymentId,
} from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import type { DatabaseScope } from "../database-scope.js";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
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
): DeploymentApplicationService {
  const controlled = (
    db: Database,
    projectId: string,
    deploymentId: string,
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
    );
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
    retry: (...args) =>
      withDatabase((db) => controlled(db, args[1], args[2]).retry(...args)),
    cancel: (...args) =>
      withDatabase((db) => controlled(db, args[1], args[2]).cancel(...args)),
  };
}
