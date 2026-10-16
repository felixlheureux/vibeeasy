import { WorkerEntrypoint } from "cloudflare:workers";
import { formatProjectId } from "@vibeeasy/contracts";
import { createDatabaseScope, type DatabaseScope } from "../database-scope.js";
import { SourceBackupOperationIdSchema } from "../development-source-backups/record.js";
import { type Env, getRuntimeConfig } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import {
  type AutomaticCheckpointResult,
  AutomaticDevelopmentCheckpointService,
} from "../ide/automatic-checkpoint.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { DevelopmentCheckpointService } from "../ide/development-checkpoint-service.js";
import { IdleRetirementService } from "../ide/idle-retirement.js";
import { projectOperations } from "../ide/project-operation.js";
import {
  createScopedCheckpointLedger,
  createScopedWorkspaceSource,
} from "../ide/scoped-persistence.js";
import { createDevelopmentDbSnapshotService } from "./development-db-snapshot-service.js";
import { createScopedCheckpointSourceCapability } from "./development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { captureNativeOrigin, receiveNativeFailure } from "./native-error.js";
import type { IdleRetirementOutcome } from "./native-io.js";
import { assertInternalProjectId, getProjectSandbox } from "./runtime.js";

/** Binding-only entrypoint; no HTTP route and no public maintenance selectors. */
export class WorkspaceMaintenance extends WorkerEntrypoint<Env> {
  async checkpoint(
    projectId: string,
    intentId: string,
    retire = false,
  ): Promise<AutomaticCheckpointResult> {
    assertInternalProjectId(projectId);
    SourceBackupOperationIdSchema.parse(intentId);
    try {
      const result = await createAutomaticCheckpointService(
        this.env,
      ).checkpoint(projectId, intentId, retire);
      if (result.outcome === "retryable")
        return {
          ...result,
          failure: captureNativeOrigin(
            enrichError(result.failure, {
              phase: "maintenance.checkpoint_pre_effect",
            }),
            this.env,
            formatProjectId(projectId),
            "maintenance.checkpoint",
            undefined,
            intentId,
          ),
        };
      return result;
    } catch (cause) {
      throw captureNativeOrigin(
        enrichError(cause, { phase: "maintenance.checkpoint" }),
        this.env,
        formatProjectId(projectId),
        "maintenance.checkpoint",
        undefined,
        intentId,
      );
    }
  }
  async retire(
    projectId: string,
    intentId: string,
  ): Promise<IdleRetirementOutcome> {
    assertInternalProjectId(projectId);
    SourceBackupOperationIdSchema.parse(intentId);
    try {
      return await new IdleRetirementService(
        createDatabaseScope(this.env),
        createWorkspaceCoordinator(
          this.env.PROJECT_COORDINATOR,
          getRuntimeConfig(this.env).coordinator,
          undefined,
          undefined,
          this.env,
        ),
        (project, intent) => retireProjectCompute(this.env, project, intent),
      ).retire(projectId, intentId);
    } catch (cause) {
      throw captureNativeOrigin(
        enrichError(cause, { phase: "maintenance.retire" }),
        this.env,
        formatProjectId(projectId),
        "maintenance.retire",
        undefined,
        intentId,
      );
    }
  }
}

/** Provider composition shared by the private entrypoint and native acceptance. */
export function createAutomaticCheckpointService(
  env: Env,
  withDatabase: DatabaseScope = createDatabaseScope(env),
): AutomaticDevelopmentCheckpointService {
  const runtime = new CloudflareWorkspaceRuntime(env);
  return new AutomaticDevelopmentCheckpointService(
    withDatabase,
    createWorkspaceCoordinator(
      env.PROJECT_COORDINATOR,
      getRuntimeConfig(env).coordinator,
      undefined,
      undefined,
      env,
    ),
    (coordinator) =>
      new DevelopmentCheckpointService(
        {
          prepareLocalCheckpoint: async (...args) => {
            // Ready-intent observation precedes this method. A new automatic
            // attempt cannot wake empty compute after unexpected physical loss.
            if (!(await getProjectSandbox(env, args[0]).mutableRuntimeActive()))
              throw new VibeEasyError("workspace.unavailable", {
                cause: new Error("automatic_checkpoint_compute_cold"),
              });
            return runtime.prepareLocalCheckpoint(...args);
          },
          resumeAfterCheckpoint: (...args) =>
            runtime.resumeAfterCheckpoint(...args),
        },
        coordinator,
        createScopedCheckpointLedger(withDatabase),
        createScopedWorkspaceSource(withDatabase),
        createDevelopmentDbSnapshotService(withDatabase, env),
        createScopedCheckpointSourceCapability(withDatabase, env),
        getRuntimeConfig(env),
      ),
    async (id) => getProjectSandbox(env, id).mutableRuntimeActive(),
    {
      available: async (id, intent) =>
        getProjectSandbox(env, id).idleComputeAvailable(intent),
      retireVerified: async (projectId, intentId) => {
        const maintenance = env.PROJECT_MAINTENANCE.getByName(projectId);
        if (!(await maintenance.coverIdleCheckpoint(intentId))) {
          await maintenance.deferIdleRetirement(intentId);
          return false;
        }
        const outcome = await retireProjectCompute(env, projectId, intentId);
        await maintenance.recordIdleRetirement(intentId, outcome);
        if (outcome === "unknown")
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("idle_retirement_unknown"),
          });
        if (outcome === "busy") await maintenance.deferIdleRetirement(intentId);
        return outcome === "retired" || outcome === "cold";
      },
    },
  );
}

/** Only called while the existing Project lease is held, including checkpoint continuation. */
export async function retireProjectCompute(
  env: Env,
  projectId: string,
  intentId: string,
): Promise<IdleRetirementOutcome> {
  const operation = projectOperations.getStore();
  if (
    !operation ||
    operation.projectId !== projectId ||
    operation.signal.aborted
  )
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("maintenance_lease_missing"),
    });
  return env.WORKSPACE_OPERATIONS.retireWorkspaceCompute(
    projectId,
    operation.token,
    intentId,
  ).catch(receiveNativeFailure);
}
