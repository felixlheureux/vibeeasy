import { newUuidV7 } from "@vibeeasy/contracts";
import { type Database, schema } from "@vibeeasy/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  DeploymentIntentService,
  declareCheckpointDeployment,
} from "../deployments/intent.js";
import { VibeEasyError } from "../errors.js";

type Checkpoint = typeof schema.developmentCheckpoints.$inferSelect;

function conflict(reason: string): VibeEasyError {
  return new VibeEasyError("workspace.outcome_unknown", {
    cause: new Error(reason),
  });
}

/** PostgreSQL side of the Project source + optional development DB staged protocol. */
export class DevelopmentCheckpointLedger {
  constructor(private readonly db: Database) {}

  /** A source operation is the whole checkpoint intent. Ready history never rewinds current truth. */
  async inspectIntent(projectId: string, intentId: string) {
    const rows = await this.db
      .select({
        checkpoint: schema.developmentCheckpoints,
        commitSha: schema.developmentSourceBackups.gitCommitSha,
        sequence: schema.projects.developmentCheckpointSequence,
      })
      .from(schema.developmentCheckpoints)
      .innerJoin(
        schema.developmentSourceBackups,
        and(
          eq(
            schema.developmentSourceBackups.id,
            schema.developmentCheckpoints.sourceBackupId,
          ),
          eq(schema.developmentSourceBackups.projectId, projectId),
        ),
      )
      .innerJoin(schema.projects, eq(schema.projects.id, projectId))
      .where(
        and(
          eq(schema.developmentCheckpoints.projectId, projectId),
          eq(schema.developmentCheckpoints.sourceBackupId, intentId),
        ),
      )
      .limit(2);
    if (rows.length > 1) throw conflict("checkpoint_intent_ambiguous");
    const row = rows[0];
    if (!row) return null;
    if (
      row.checkpoint.status !== "ready" &&
      row.checkpoint.sequence !== row.sequence
    )
      throw conflict("checkpoint_intent_superseded");
    return { checkpoint: row.checkpoint, commitSha: row.commitSha };
  }

  /** Observation only: never retries a transaction or advances the pointer. */
  async inspectFinalized(
    projectId: string,
    checkpointId: string,
  ): Promise<{ value: Checkpoint } | null> {
    const [row] = await this.db
      .select({ checkpoint: schema.developmentCheckpoints })
      .from(schema.developmentCheckpoints)
      .where(
        and(
          eq(schema.developmentCheckpoints.projectId, projectId),
          eq(schema.developmentCheckpoints.id, checkpointId),
          eq(schema.developmentCheckpoints.status, "ready"),
        ),
      )
      .limit(1);
    return row ? { value: row.checkpoint } : null;
  }

  async inspectStaged(
    projectId: string,
    sourceBackupId: string,
    snapshotId: string | null,
  ): Promise<{ value: Checkpoint } | null> {
    const [row] = await this.db
      .select({ checkpoint: schema.developmentCheckpoints })
      .from(schema.developmentCheckpoints)
      .innerJoin(
        schema.projects,
        and(
          eq(schema.projects.id, schema.developmentCheckpoints.projectId),
          eq(
            schema.projects.developmentCheckpointSequence,
            schema.developmentCheckpoints.sequence,
          ),
        ),
      )
      .where(
        and(
          eq(schema.developmentCheckpoints.projectId, projectId),
          eq(schema.developmentCheckpoints.sourceBackupId, sourceBackupId),
          snapshotId === null
            ? isNull(schema.developmentCheckpoints.snapshotId)
            : eq(schema.developmentCheckpoints.snapshotId, snapshotId),
        ),
      )
      .limit(1);
    return row ? { value: row.checkpoint } : null;
  }

  /** No pointer is a new Project only when no checkpoint attempt exists. */
  async currentForHydration(projectId: string): Promise<Checkpoint | null> {
    const [project] = await this.db
      .select({
        currentDevelopmentCheckpointId:
          schema.projects.currentDevelopmentCheckpointId,
        developmentCheckpointSequence:
          schema.projects.developmentCheckpointSequence,
      })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
      .limit(1);
    if (!project) throw conflict("checkpoint_project_missing");
    if (!project.currentDevelopmentCheckpointId) {
      const [attempt] = await this.db
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId))
        .limit(1);
      if (attempt || project.developmentCheckpointSequence !== 0)
        throw conflict("checkpoint_incomplete");
      return null;
    }
    const [current] = await this.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(
        and(
          eq(
            schema.developmentCheckpoints.id,
            project.currentDevelopmentCheckpointId,
          ),
          eq(schema.developmentCheckpoints.projectId, projectId),
        ),
      )
      .limit(1);
    if (current?.status !== "ready" || !current.sourceBackupId)
      throw conflict("checkpoint_source_invalid");
    return current;
  }

  /** Pair the restored local source with the exact current development DB. */
  async resolveForRestore(
    projectId: string,
    sourceSha: string,
    verifySnapshot: (snapshotId: string) => Promise<void>,
  ): Promise<Checkpoint | null> {
    const current = await this.selectForRestore(projectId, sourceSha);
    if (current?.snapshotId !== null && current?.snapshotId !== undefined)
      await verifySnapshot(current.snapshotId);
    return current;
  }

  /** Select exact SQL identity before any provider snapshot verification. */
  async selectForRestore(
    projectId: string,
    sourceSha: string,
  ): Promise<Checkpoint | null> {
    if (!/^[a-f0-9]{40}$/.test(sourceSha))
      throw conflict("checkpoint_source_sha_invalid");
    const current = await this.currentForHydration(projectId);
    if (!current) return null;
    if (!current.sourceBackupId) throw conflict("checkpoint_source_invalid");
    const [backup] = await this.db
      .select()
      .from(schema.developmentSourceBackups)
      .where(
        and(
          eq(schema.developmentSourceBackups.id, current.sourceBackupId),
          eq(schema.developmentSourceBackups.projectId, projectId),
        ),
      )
      .limit(1);
    if (!backup || backup.gitCommitSha !== sourceSha)
      throw conflict("checkpoint_source_mismatch");
    return current;
  }

  async stage(
    projectId: string,
    sourceBackupId: string,
    snapshotId: string | null,
    reason: "manual" | "automatic" = "automatic",
    userId?: string,
  ): Promise<Checkpoint> {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
        .for("update")
        .limit(1);
      if (!project) throw conflict("checkpoint_project_missing");
      if (userId) {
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
      }
      const [backup] = await tx
        .select()
        .from(schema.developmentSourceBackups)
        .where(
          and(
            eq(schema.developmentSourceBackups.projectId, projectId),
            eq(schema.developmentSourceBackups.id, sourceBackupId),
          ),
        )
        .limit(1);
      if (!backup) throw conflict("checkpoint_source_backup_not_ready");
      if (snapshotId !== null) {
        const [snapshot] = await tx
          .select({ status: schema.developmentDbSnapshots.status })
          .from(schema.developmentDbSnapshots)
          .where(
            and(
              eq(schema.developmentDbSnapshots.projectId, projectId),
              eq(schema.developmentDbSnapshots.id, snapshotId),
            ),
          )
          .limit(1);
        if (snapshot?.status !== "ready")
          throw conflict("checkpoint_snapshot_not_ready");
      }
      if (project.currentDevelopmentCheckpointId) {
        const [current] = await tx
          .select()
          .from(schema.developmentCheckpoints)
          .where(
            eq(
              schema.developmentCheckpoints.id,
              project.currentDevelopmentCheckpointId,
            ),
          )
          .limit(1);
        if (
          current?.status === "ready" &&
          current.sourceBackupId === sourceBackupId &&
          current.snapshotId === snapshotId
        )
          return current;
      }
      const [latest] = await tx
        .select()
        .from(schema.developmentCheckpoints)
        .where(eq(schema.developmentCheckpoints.projectId, projectId))
        .orderBy(desc(schema.developmentCheckpoints.sequence))
        .limit(1);
      if (
        latest?.status === "staged" &&
        latest.sequence === project.developmentCheckpointSequence &&
        latest.sourceBackupId === sourceBackupId &&
        latest.snapshotId === snapshotId
      )
        return latest;
      const sequence = project.developmentCheckpointSequence + 1;
      await tx
        .update(schema.projects)
        .set({ developmentCheckpointSequence: sequence })
        .where(eq(schema.projects.id, projectId));
      const [staged] = await tx
        .insert(schema.developmentCheckpoints)
        .values({
          id: newUuidV7(),
          projectId,
          snapshotId,
          sourceBackupId,
          reason,
          sequence,
        })
        .returning();
      if (!staged) throw conflict("checkpoint_stage_missing");
      return staged;
    });
  }

  inspectDeployment(projectId: string, checkpointId: string) {
    return new DeploymentIntentService(this.db).inspectCheckpoint(
      projectId,
      checkpointId,
    );
  }

  async finalize(
    projectId: string,
    checkpointId: string,
    userId?: string,
  ): Promise<Checkpoint> {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, projectId))
        .for("update")
        .limit(1);
      if (userId) {
        if (!project) throw conflict("checkpoint_project_missing");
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
      }
      const [checkpoint] = await tx
        .select()
        .from(schema.developmentCheckpoints)
        .where(
          and(
            eq(schema.developmentCheckpoints.id, checkpointId),
            eq(schema.developmentCheckpoints.projectId, projectId),
          ),
        )
        .limit(1);
      if (
        !project ||
        !checkpoint ||
        checkpoint.sequence !== project.developmentCheckpointSequence
      )
        throw conflict("checkpoint_stale_finalization");
      if (checkpoint.status === "ready") {
        if (project.currentDevelopmentCheckpointId !== checkpoint.id)
          throw conflict("checkpoint_ready_pointer_mismatch");
        return checkpoint;
      }
      if (checkpoint.snapshotId !== null) {
        const [snapshot] = await tx
          .select()
          .from(schema.developmentDbSnapshots)
          .where(
            and(
              eq(schema.developmentDbSnapshots.projectId, projectId),
              eq(schema.developmentDbSnapshots.id, checkpoint.snapshotId),
            ),
          )
          .limit(1);
        if (snapshot?.status !== "ready")
          throw conflict("checkpoint_snapshot_not_ready");
      }
      if (checkpoint.sourceBackupId) {
        const [backup] = await tx
          .select()
          .from(schema.developmentSourceBackups)
          .where(
            and(
              eq(schema.developmentSourceBackups.projectId, projectId),
              eq(schema.developmentSourceBackups.id, checkpoint.sourceBackupId),
            ),
          )
          .limit(1);
        if (!backup) throw conflict("checkpoint_source_backup_not_ready");
      }
      const [ready] = await tx
        .update(schema.developmentCheckpoints)
        .set({ status: "ready", readyAt: new Date() })
        .where(
          and(
            eq(schema.developmentCheckpoints.id, checkpointId),
            eq(schema.developmentCheckpoints.status, "staged"),
          ),
        )
        .returning();
      if (!ready) throw conflict("checkpoint_finalization_lost");
      await tx
        .update(schema.projects)
        .set({ currentDevelopmentCheckpointId: checkpointId })
        .where(
          and(
            eq(schema.projects.id, projectId),
            eq(
              schema.projects.developmentCheckpointSequence,
              checkpoint.sequence,
            ),
          ),
        );
      if (ready.reason === "manual")
        await declareCheckpointDeployment(tx, projectId, checkpointId);
      return ready;
    });
  }
}
