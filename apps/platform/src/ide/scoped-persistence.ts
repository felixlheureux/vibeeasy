import type { DatabaseScope } from "../database-scope.js";
import { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import { WorkspaceSourceService } from "./workspace-source.js";

/** Each method owns its connected SQL phase and returns only plain result data. */
export function createScopedCheckpointLedger(withDatabase: DatabaseScope) {
  return {
    stage: (...args: Parameters<DevelopmentCheckpointLedger["stage"]>) =>
      withDatabase((db) => new DevelopmentCheckpointLedger(db).stage(...args)),
    finalize: (...args: Parameters<DevelopmentCheckpointLedger["finalize"]>) =>
      withDatabase((db) =>
        new DevelopmentCheckpointLedger(db).finalize(...args),
      ),
    inspectStaged: (
      ...args: Parameters<DevelopmentCheckpointLedger["inspectStaged"]>
    ) =>
      withDatabase((db) =>
        new DevelopmentCheckpointLedger(db).inspectStaged(...args),
      ),
    inspectFinalized: (
      ...args: Parameters<DevelopmentCheckpointLedger["inspectFinalized"]>
    ) =>
      withDatabase((db) =>
        new DevelopmentCheckpointLedger(db).inspectFinalized(...args),
      ),
    inspectIntent: (
      ...args: Parameters<DevelopmentCheckpointLedger["inspectIntent"]>
    ) =>
      withDatabase((db) =>
        new DevelopmentCheckpointLedger(db).inspectIntent(...args),
      ),
    inspectDeployment: (
      ...args: Parameters<DevelopmentCheckpointLedger["inspectDeployment"]>
    ) =>
      withDatabase((db) =>
        new DevelopmentCheckpointLedger(db).inspectDeployment(...args),
      ),
  };
}

export function createScopedWorkspaceSource(withDatabase: DatabaseScope) {
  return {
    template: (...args: Parameters<WorkspaceSourceService["template"]>) =>
      withDatabase((db) => new WorkspaceSourceService(db).template(...args)),
    currentCheckpoint: (
      ...args: Parameters<WorkspaceSourceService["currentCheckpoint"]>
    ) =>
      withDatabase((db) =>
        new WorkspaceSourceService(db).currentCheckpoint(...args),
      ),
  };
}
