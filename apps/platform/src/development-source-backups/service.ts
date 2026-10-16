import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "../ide/operation-deadline.js";
import {
  SourceBackupOperationIdSchema,
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "./record.js";

type Backup = typeof schema.developmentSourceBackups.$inferSelect;

export function sourceBackupRecord(row: Backup): SourceBackupRecord {
  return SourceBackupRecordSchema.parse({
    id: row.providerBackupId,
    dir: row.dir,
    size: row.sizeBytes,
    sha256: row.sha256,
    format: row.format,
  });
}

/** Internal metadata seam. Callers authorize the Project; source mutations require its lease. */
export class DevelopmentSourceBackupService {
  constructor(
    private readonly db: Database,
    private readonly verifyObject?: (
      record: SourceBackupRecord,
      deadline: IOperationDeadline,
    ) => Promise<boolean>,
  ) {}

  async verify(
    projectId: string,
    id: string,
    gitCommitSha: string,
    deadline?: IOperationDeadline,
  ): Promise<void> {
    deadline?.ensureHeadroom();
    const row = await this.get(projectId, id);
    if (
      !row ||
      row.gitCommitSha !== gitCommitSha ||
      !this.verifyObject ||
      !deadline ||
      !(await this.verifyObject(sourceBackupRecord(row), deadline))
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("source_backup_object_unverified"),
      });
  }

  async get(projectId: string, id: string): Promise<Backup | null> {
    const [row] = await this.db
      .select()
      .from(schema.developmentSourceBackups)
      .where(
        and(
          eq(schema.developmentSourceBackups.projectId, projectId),
          eq(schema.developmentSourceBackups.id, id),
        ),
      )
      .limit(1);
    if (row) sourceBackupRecord(row);
    return row ?? null;
  }

  async register(
    projectId: string,
    operationId: string,
    gitCommitSha: string,
    input: SourceBackupRecord,
    userId?: string,
  ): Promise<Backup> {
    const id = SourceBackupOperationIdSchema.parse(operationId);
    const commit = z
      .string()
      .regex(/^[0-9a-f]{40}$/)
      .parse(gitCommitSha);
    const record = SourceBackupRecordSchema.parse(input);
    if (userId) {
      return this.db.transaction(async (tx) => {
        const [project] = await tx
          .select({ workspaceId: schema.projects.workspaceId })
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .for("share")
          .limit(1);
        if (!project) throw new VibeEasyError("project.not_found");
        const [member] = await tx
          .select({ userId: schema.workspaceMembers.userId })
          .from(schema.workspaceMembers)
          .where(
            and(
              eq(schema.workspaceMembers.workspaceId, project.workspaceId),
              eq(schema.workspaceMembers.userId, userId),
            ),
          )
          .for("share")
          .limit(1);
        if (!member) throw new VibeEasyError("workspace.not_found");
        await tx
          .insert(schema.developmentSourceBackups)
          .values({
            id,
            projectId,
            providerBackupId: record.id,
            dir: record.dir,
            sizeBytes: record.size,
            sha256: record.sha256,
            format: record.format,
            gitCommitSha: commit,
          })
          .onConflictDoNothing();
        const [row] = await tx
          .select()
          .from(schema.developmentSourceBackups)
          .where(
            and(
              eq(schema.developmentSourceBackups.projectId, projectId),
              eq(schema.developmentSourceBackups.id, id),
            ),
          )
          .limit(1);
        this.assertRegistered(row, record, commit);
        return row;
      });
    }
    await this.db
      .insert(schema.developmentSourceBackups)
      .values({
        id,
        projectId,
        providerBackupId: record.id,
        dir: record.dir,
        sizeBytes: record.size,
        sha256: record.sha256,
        format: record.format,
        gitCommitSha: commit,
      })
      .onConflictDoNothing();
    const row = await this.get(projectId, id);
    this.assertRegistered(row, record, commit);
    return row;
  }

  private assertRegistered(
    row: Backup | null | undefined,
    record: SourceBackupRecord,
    commit: string,
  ): asserts row is Backup {
    if (
      !row ||
      row.providerBackupId !== record.id ||
      row.dir !== record.dir ||
      row.sizeBytes !== record.size ||
      row.sha256 !== record.sha256 ||
      row.format !== record.format ||
      row.gitCommitSha !== commit
    )
      throw new VibeEasyError("workspace.unavailable", {
        cause: new Error("source_backup_metadata_conflict"),
      });
  }
}
