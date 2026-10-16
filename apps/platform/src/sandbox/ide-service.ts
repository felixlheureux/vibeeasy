import type { DatabaseScope } from "../database-scope.js";
import { DeploymentIntentService } from "../deployments/intent.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import { AdmittedIdeOperations } from "../ide/admitted-operations.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import {
  createScopedCheckpointLedger,
  createScopedWorkspaceSource,
} from "../ide/scoped-persistence.js";
import { HeadlessIdeService } from "../ide/service.js";
import type { Telemetry } from "../observability.js";
import { createScopedProjects } from "../projects/scoped-service.js";
import { ProjectsService } from "../projects/service.js";
import { WorkflowControl } from "../workflows/control.js";
import { CloudflareCodeIntelligenceRuntime } from "./code-intelligence.js";
import {
  createDevelopmentDbRecovery,
  createDevelopmentDbSnapshotService,
} from "./development-db-snapshot-service.js";
import { createScopedCheckpointSourceCapability } from "./development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { markProjectMutableActivity } from "./project-maintenance.js";

/** Operation capabilities open independent SQL scopes around each durable phase. */
export function createHeadlessIdeService(
  env: Env,
  withDatabase: DatabaseScope,
  telemetry?: Telemetry,
  admissionSignal?: AbortSignal,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
) {
  return new HeadlessIdeService(
    (action) =>
      withDatabase((db) =>
        action({
          projects: new ProjectsService(db, getQuotaPolicy(env).projects),
        }),
      ),
    createWorkspaceCoordinator(
      env.PROJECT_COORDINATOR,
      getRuntimeConfig(env).coordinator,
      admissionSignal,
      retainAdmissionCleanup,
      env,
    ),
    (projectId) => markProjectMutableActivity(env, projectId),
    (coordinator) =>
      new AdmittedIdeOperations(
        null,
        createScopedProjects(withDatabase, getQuotaPolicy(env).projects),
        new CloudflareWorkspaceRuntime(
          env,
          undefined,
          undefined,
          undefined,
          createDevelopmentDbRecovery(withDatabase, env),
        ),
        coordinator,
        telemetry,
        getQuotaPolicy(env),
        getRuntimeConfig(env),
        new CloudflareCodeIntelligenceRuntime(
          env,
          undefined,
          undefined,
          getRuntimeConfig(env),
          getQuotaPolicy(env).observation,
          createDevelopmentDbRecovery(withDatabase, env),
        ),
        createDevelopmentDbSnapshotService(withDatabase, env),
        createScopedCheckpointLedger(withDatabase),
        createScopedCheckpointSourceCapability(withDatabase, env),
        createScopedWorkspaceSource(withDatabase),
        new DeploymentIntentService(
          withDatabase,
          new WorkflowControl(env.DEPLOYMENT_WORKFLOW, "deployment"),
        ),
      ),
  );
}
