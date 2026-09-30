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
    remoteSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    deadline?.ensureHeadroom();
    const checkpoint = await this.ledger.resolveForRestore(
      projectId,
      remoteSha,
      (snapshotId) => this.snapshots.verify(projectId, snapshotId, deadline),
    );
    if (!checkpoint) return;
    deadline?.ensureHeadroom();
    const staged = await this.snapshots.stageForImport(
      projectId,
      checkpoint.snapshotId,
      deadline,
    );
    try {
      deadline?.ensureHeadroom();
      await this.importer.importVerifiedSql(projectId, staged.path, deadline);
    } finally {
      await staged.cleanup();
    }
  }
}
