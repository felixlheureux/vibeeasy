import type { DatabaseScope } from "../database-scope.js";
import { DeploymentIntentService } from "../deployments/intent.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { AdmittedIdeOperations } from "../ide/admitted-operations.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { createPreviewUrlIssuer } from "../ide/preview-token.js";
import { HeadlessIdeService } from "../ide/service.js";
import type { Telemetry } from "../observability.js";
import { ProjectsService } from "../projects/service.js";
import { WorkflowControl } from "../workflows/control.js";
import { CloudflareCodeIntelligenceRuntime } from "./code-intelligence.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "./development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "./development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { createPreviewReadinessObserver } from "./preview-readiness.js";
import { markProjectMutableActivity } from "./project-maintenance.js";

/** All DB-backed runtime/checkpoint capabilities are owned by the admitted DB scope. */
export function createHeadlessIdeService(
  env: Env,
  withDatabase: DatabaseScope,
  telemetry?: Telemetry,
  admissionSignal?: AbortSignal,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
) {
  return new HeadlessIdeService(
    (action) =>
      withDatabase((db) => {
        const projects = new ProjectsService(db, getQuotaPolicy(env).projects);
        return action({
          projects,
          operations: (coordinator) =>
            new AdmittedIdeOperations(
              db,
              projects,
              new CloudflareWorkspaceRuntime(
                env,
                undefined,
                undefined,
                undefined,
                createDevelopmentDbRecovery(db, env),
              ),
              coordinator,
              createPreviewUrlIssuer({
                sandboxAccessSecret: env.SANDBOX_ACCESS_SECRET ?? "",
                previewBaseHost:
                  env.PREVIEW_BASE_HOST ?? env.SANDBOX_HOSTNAME ?? "",
                previewHostPrefix: env.PREVIEW_HOST_PREFIX,
                timing: getRuntimeConfig(env).preview,
              }),
              telemetry,
              getQuotaPolicy(env),
              getRuntimeConfig(env),
              new CloudflareCodeIntelligenceRuntime(
                env,
                undefined,
                undefined,
                getRuntimeConfig(env),
                getQuotaPolicy(env).observation,
                createDevelopmentDbRecovery(db, env),
              ),
              createDevelopmentDbSnapshotService(db, env),
              undefined,
              createCheckpointSourceCapability(db, env),
              undefined,
              new DeploymentIntentService(
                db,
                new WorkflowControl(env.DEPLOYMENT_WORKFLOW, "deployment"),
              ),
              createPreviewReadinessObserver(getRuntimeConfig(env).operations),
            ),
        });
      }),
    createWorkspaceCoordinator(
      env.PROJECT_COORDINATOR,
      getRuntimeConfig(env).coordinator,
      admissionSignal,
      retainAdmissionCleanup,
    ),
    (projectId) => markProjectMutableActivity(env, projectId),
  );
}
