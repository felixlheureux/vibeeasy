import type { QuotaPolicy } from "@vibeeasy/config";
import type { DatabaseScope } from "../database-scope.js";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { VibeEasyError } from "../errors.js";
import { WorkspaceSourceService } from "../ide/workspace-source.js";
import type { Principal } from "../principal.js";
import { ProjectsService } from "./service.js";
import { SourceArchiveCancelled } from "./source-archive-cancelled.js";

export interface SourceArchiveReader {
  open(
    record: SourceBackupRecord,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>>;
}

/** Read-only immutable selection; no activity, lease or compute admission. */
export class ProjectSourceArchiveService {
  constructor(
    private readonly withDatabase: DatabaseScope,
    private readonly quota: QuotaPolicy,
    private readonly reader: SourceArchiveReader,
  ) {}

  async read(actor: Principal, projectId: string, signal: AbortSignal) {
    if (signal.aborted) throw new SourceArchiveCancelled();
    const checkpoint = await this.withDatabase(async (db) => {
      const project = await new ProjectsService(
        db,
        this.quota.projects,
      ).getAuthorizedProject(actor, projectId);
      try {
        return await new WorkspaceSourceService(db).currentCheckpoint(
          project.id,
        );
      } catch (cause) {
        throw new VibeEasyError("source.unavailable", {
          cause,
          diagnostic: { phase: "source.archive_checkpoint" },
        });
      }
    });
    if (!checkpoint) throw new VibeEasyError("source.checkpoint_not_available");
    if (checkpoint.record.size > this.quota.workspace.maxSourceArchiveBytes)
      throw new VibeEasyError("source.archive_too_large");
    const body = await this.reader.open(checkpoint.record, signal);
    return {
      body,
      size: checkpoint.record.size,
      sha256: checkpoint.record.sha256,
      commitSha: checkpoint.commitSha,
    };
  }
}
