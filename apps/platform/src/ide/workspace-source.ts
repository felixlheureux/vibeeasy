import { type Database, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import {
  DevelopmentSourceBackupService,
  sourceBackupRecord,
} from "../development-source-backups/service.js";
import { VibeEasyError } from "../errors.js";
import { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import type { WorkspaceSource } from "./runtime.js";

/** Internal durable source selection. Callers authorize; mutable source operations also own the Project lease. */
export class WorkspaceSourceService {
  constructor(private readonly db: Database) {}

  async template(projectId: string): Promise<WorkspaceSource> {
    const [selected] = await this.db
      .select({
        versionId: schema.projectTemplateVersions.id,
        sourceRef: schema.projectTemplateVersions.sourceRef,
        databaseEnabled: schema.projects.databaseEnabled,
        accountsEnabled: schema.projects.accountsEnabled,
        continuityBootstrapAllowed: schema.projects.sourceContinuityBootstrap,
      })
      .from(schema.projects)
      .innerJoin(
        schema.projectTemplateVersions,
        eq(
          schema.projects.templateVersionId,
          schema.projectTemplateVersions.id,
        ),
      )
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!selected?.sourceRef) throw new VibeEasyError("project.provisioning");
    return {
      branch: "vibeeasy/dev",
      databaseEnabled: selected.databaseEnabled,
      accountsEnabled: selected.accountsEnabled,
      template: {
        versionId: selected.versionId,
        sourceRef: selected.sourceRef,
        bootstrapAllowed: false,
        continuityBootstrapAllowed: selected.continuityBootstrapAllowed,
      },
    };
  }

  /** Resolve one immutable current checkpoint. Hydration/mutation callers read after acquiring the lease. */
  async currentCheckpoint(
    projectId: string,
  ): Promise<WorkspaceSource["checkpoint"] | null> {
    const checkpoint = await new DevelopmentCheckpointLedger(
      this.db,
    ).currentForHydration(projectId);
    if (!checkpoint) return null;
    const backup = checkpoint.sourceBackupId
      ? await new DevelopmentSourceBackupService(this.db).get(
          projectId,
          checkpoint.sourceBackupId,
        )
      : null;
    if (!backup || !/^[0-9a-f]{40}$/.test(backup.gitCommitSha))
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("checkpoint_source_backup_missing_or_invalid"),
      });
    return {
      checkpointId: checkpoint.id,
      record: sourceBackupRecord(backup),
      commitSha: backup.gitCommitSha,
    };
  }
}
