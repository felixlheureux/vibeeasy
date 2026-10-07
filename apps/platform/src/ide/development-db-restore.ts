import { VibeEasyError } from "../errors.js";
import type { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import type { IOperationDeadline } from "./operation-deadline.js";

/** The application layer selects a durable pair; the provider only imports verified SQL. */
export interface DevelopmentDbRestoreSnapshot {
  verify(
    projectId: string,
    snapshotId: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
  stageForImport(
    projectId: string,
    snapshotId: string,
    deadline?: IOperationDeadline,
  ): Promise<{ path: string; cleanup(): Promise<void> }>;
}

export interface DevelopmentDbImporter {
  importVerifiedSql(
    projectId: string,
    path: string,
    deadline?: IOperationDeadline,
  ): Promise<void>;
}

export class DevelopmentDbRestoreService {
  constructor(
    private readonly ledger: Pick<
      DevelopmentCheckpointLedger,
      "resolveForRestore"
    >,
    private readonly snapshots: DevelopmentDbRestoreSnapshot,
    private readonly importer: DevelopmentDbImporter,
  ) {}

  async restore(
    projectId: string,
    sourceSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    deadline?.ensureHeadroom();
    const checkpoint = await this.ledger.resolveForRestore(
      projectId,
      sourceSha,
      (snapshotId) => this.snapshots.verify(projectId, snapshotId, deadline),
    );
    if (!checkpoint || checkpoint.snapshotId === null) return;
    deadline?.ensureHeadroom();
    const staged = await this.snapshots.stageForImport(
      projectId,
      checkpoint.snapshotId,
      deadline,
    );
    try {
      deadline?.ensureHeadroom();
      await this.importer.importVerifiedSql(projectId, staged.path, deadline);
    } catch (error) {
      // An unresolved import may still read the staged SQL. Retain its evidence.
      if (
        !(
          error instanceof VibeEasyError &&
          (error.code === "workspace.outcome_unknown" ||
            error.code === "execution.outcome_unknown")
        )
      ) {
        try {
          await staged.cleanup();
        } catch (cleanupError) {
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new AggregateError(
              [error, cleanupError],
              "restore_cleanup_failed",
            ),
          });
        }
      }
      throw error;
    }
    await staged.cleanup();
  }
}
