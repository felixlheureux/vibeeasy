import { WorkerEntrypoint } from "cloudflare:workers";
import { createDatabaseScope, type DatabaseScope } from "../database-scope.js";
import { SourceBackupOperationIdSchema } from "../development-source-backups/record.js";
import { type Env, getRuntimeConfig } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { AutomaticDevelopmentCheckpointService } from "../ide/automatic-checkpoint.js";
import { createWorkspaceCoordinator } from "../ide/coordinator-client.js";
import { DevelopmentCheckpointService } from "../ide/development-checkpoint-service.js";
import { DevelopmentCheckpointLedger } from "../ide/development-checkpoints.js";
import { WorkspaceSourceService } from "../ide/workspace-source.js";
import { createDevelopmentDbSnapshotService } from "./development-db-snapshot-service.js";
import { createCheckpointSourceCapability } from "./development-source-backup-service.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { assertInternalProjectId, getProjectSandbox } from "./runtime.js";

/** Binding-only entrypoint; no HTTP route and no public maintenance selectors. */
export class WorkspaceMaintenance extends WorkerEntrypoint<Env> {
  async checkpoint(
    projectId: string,
    intentId: string,
  ): Promise<{ backgroundActive: boolean }> {
    assertInternalProjectId(projectId);
    SourceBackupOperationIdSchema.parse(intentId);
    return createAutomaticCheckpointService(this.env).checkpoint(
      projectId,
      intentId,
    );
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
    ),
    (db, coordinator) =>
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
        new DevelopmentCheckpointLedger(db),
        new WorkspaceSourceService(db),
        createDevelopmentDbSnapshotService(db, env),
        createCheckpointSourceCapability(db, env),
        getRuntimeConfig(env),
      ),
    async (id) => getProjectSandbox(env, id).mutableRuntimeActive(),
  );
}
