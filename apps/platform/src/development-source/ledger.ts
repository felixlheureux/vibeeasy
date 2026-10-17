import { type Database, schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { VibeEasyError } from "../errors.js";
import { encodeSourceManifest, type SourceManifest } from "./manifest.js";
import type { SourceRevision } from "./r2-store.js";

type Attempt = typeof schema.sourceRevisions.$inferSelect;
type PinPurpose = (typeof schema.sourceRevisionPins.$inferInsert)["purpose"];

function blocked(reason: string): VibeEasyError {
  return new VibeEasyError("workspace.outcome_unknown", {
    cause: new Error(reason),
  });
}

/** Source business truth. Every transition takes the Project lock; no provider call occurs here. */
export class SourceRevisionLedger {
  constructor(private readonly db: Database) {}

  private async authorized(
    tx: Pick<Database, "select">,
    projectId: string,
    userId: string,
    lock: boolean,
  ) {
    const query = tx
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId));
    const [project] = await (lock ? query.for("update") : query).limit(1);
    if (!project) throw new VibeEasyError("workspace.not_found");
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
    return project;
  }

  /** Handoff is refused while a prior attempt is unresolved. Reconcile it first. */
  async advanceWriterEpoch(projectId: string, userId: string): Promise<number> {
    return this.db.transaction(async (tx) => {
      const project = await this.authorized(tx, projectId, userId, true);
      if (project.activeSourceAttemptId)
        throw blocked("source_attempt_unresolved");
      const epoch = project.sourceWriterEpoch + 1;
      if (!Number.isSafeInteger(epoch)) throw blocked("source_epoch_exhausted");
      await tx
        .update(schema.projects)
        .set({ sourceWriterEpoch: epoch })
        .where(eq(schema.projects.id, projectId));
      return epoch;
    });
  }

  /** The caller supplies a durable UUID so a lost claim response can inspect it. */
  async claim(input: {
    projectId: string;
    userId: string;
    attemptId: string;
    writerEpoch: number;
    capturedGeneration: number;
  }): Promise<Attempt> {
    if (
      !Number.isSafeInteger(input.capturedGeneration) ||
      input.capturedGeneration < 0
    )
      throw blocked("source_generation_invalid");
    return this.db.transaction(async (tx) => {
      const project = await this.authorized(
        tx,
        input.projectId,
        input.userId,
        true,
      );
      const [prior] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, input.projectId),
            eq(schema.sourceRevisions.id, input.attemptId),
          ),
        )
        .limit(1);
      if (prior) {
        if (
          prior.writerEpoch !== input.writerEpoch ||
          prior.capturedGeneration !== input.capturedGeneration
        )
          throw blocked("source_attempt_identity_mismatch");
        return prior;
      }
      if (
        input.writerEpoch !== project.sourceWriterEpoch ||
        input.writerEpoch < 1
      )
        throw blocked("source_writer_stale");
      if (project.activeSourceAttemptId)
        throw blocked("source_attempt_unresolved");
      if (project.latestSavedSourceRevisionId) {
        const [saved] = await tx
          .select({
            writerEpoch: schema.sourceRevisions.writerEpoch,
            capturedGeneration: schema.sourceRevisions.capturedGeneration,
          })
          .from(schema.sourceRevisions)
          .where(
            and(
              eq(schema.sourceRevisions.projectId, input.projectId),
              eq(
                schema.sourceRevisions.id,
                project.latestSavedSourceRevisionId,
              ),
            ),
          )
          .limit(1);
        if (!saved) throw blocked("source_saved_revision_missing");
        if (
          saved.writerEpoch === input.writerEpoch &&
          input.capturedGeneration < saved.capturedGeneration
        )
          throw blocked("source_generation_regression");
      }
      const sequence = project.sourceSaveSequence + 1;
      if (!Number.isSafeInteger(sequence))
        throw blocked("source_sequence_exhausted");
      const [attempt] = await tx
        .insert(schema.sourceRevisions)
        .values({
          id: input.attemptId,
          projectId: input.projectId,
          writerEpoch: input.writerEpoch,
          sequence,
          capturedGeneration: input.capturedGeneration,
        })
        .returning();
      if (!attempt) throw blocked("source_claim_missing");
      await tx
        .update(schema.projects)
        .set({
          activeSourceAttemptId: attempt.id,
          sourceSaveSequence: sequence,
        })
        .where(eq(schema.projects.id, input.projectId));
      return attempt;
    });
  }

  /** Read only; a failed observation is never interpreted as an absent attempt. */
  async inspect(projectId: string, userId: string, attemptId: string) {
    return this.db.transaction(async (tx) => {
      await this.authorized(tx, projectId, userId, false);
      const [attempt] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, projectId),
            eq(schema.sourceRevisions.id, attemptId),
          ),
        )
        .limit(1);
      return attempt ?? null;
    });
  }

  /** The previous ready revision and unresolved attempt are read in one short scope. */
  async saveState(projectId: string, userId: string) {
    const project = await this.authorized(this.db, projectId, userId, false);
    const saved = project.latestSavedSourceRevisionId
      ? await this.inspect(
          projectId,
          userId,
          project.latestSavedSourceRevisionId,
        )
      : null;
    if (project.latestSavedSourceRevisionId && saved?.status !== "ready")
      throw blocked("source_saved_revision_missing");
    return {
      activeAttemptId: project.activeSourceAttemptId,
      writerEpoch: project.sourceWriterEpoch,
      savedRevision: saved?.manifestDigest ?? null,
      savedGeneration: saved?.capturedGeneration ?? null,
    };
  }

  /** A byte-identical capture has no new business revision. */
  async completeNoChange(
    projectId: string,
    userId: string,
    attemptId: string,
    digest: string,
  ) {
    return this.db.transaction(async (tx) => {
      const project = await this.authorized(tx, projectId, userId, true);
      const [attempt] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, projectId),
            eq(schema.sourceRevisions.id, attemptId),
          ),
        )
        .limit(1);
      if (
        attempt?.status !== "claimed" ||
        project.activeSourceAttemptId !== attemptId ||
        project.sourceWriterEpoch !== attempt.writerEpoch ||
        project.sourceSaveSequence !== attempt.sequence
      )
        throw blocked("source_attempt_not_current");
      const [saved] = project.latestSavedSourceRevisionId
        ? await tx
            .select()
            .from(schema.sourceRevisions)
            .where(
              and(
                eq(schema.sourceRevisions.projectId, projectId),
                eq(
                  schema.sourceRevisions.id,
                  project.latestSavedSourceRevisionId,
                ),
              ),
            )
            .limit(1)
        : [];
      if (
        saved?.status !== "ready" ||
        saved.manifestDigest !== digest ||
        attempt.manifestDigest !== null
      )
        throw blocked("source_no_change_identity_mismatch");
      await tx
        .update(schema.sourceRevisions)
        .set({ status: "superseded" })
        .where(eq(schema.sourceRevisions.id, attemptId));
      await tx
        .update(schema.projects)
        .set({ activeSourceAttemptId: null })
        .where(eq(schema.projects.id, projectId));
      return saved;
    });
  }

  /** Capture is complete; persist expected immutable identity before any R2 PUT. */
  async stageManifest(input: {
    projectId: string;
    userId: string;
    attemptId: string;
    manifest: SourceManifest;
  }): Promise<Attempt> {
    const encoded = await encodeSourceManifest(input.manifest.entries);
    const fileCount = encoded.manifest.entries.length;
    const totalBytes = encoded.manifest.entries.reduce(
      (sum, entry) => sum + entry.size,
      0,
    );
    return this.db.transaction(async (tx) => {
      const project = await this.authorized(
        tx,
        input.projectId,
        input.userId,
        true,
      );
      const [attempt] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, input.projectId),
            eq(schema.sourceRevisions.id, input.attemptId),
          ),
        )
        .limit(1);
      if (
        attempt?.status !== "claimed" ||
        project.activeSourceAttemptId !== attempt?.id ||
        project.sourceWriterEpoch !== attempt?.writerEpoch
      )
        throw blocked("source_attempt_not_current");
      if (attempt.manifestDigest !== null) {
        if (
          attempt.manifestDigest !== encoded.revision ||
          attempt.fileCount !== fileCount ||
          attempt.totalBytes !== totalBytes
        )
          throw blocked("source_attempt_manifest_mismatch");
        return attempt;
      }
      const [staged] = await tx
        .update(schema.sourceRevisions)
        .set({ manifestDigest: encoded.revision, fileCount, totalBytes })
        .where(eq(schema.sourceRevisions.id, attempt.id))
        .returning();
      if (!staged) throw blocked("source_manifest_stage_missing");
      return staged;
    });
  }

  /** The store must have verified the complete immutable manifest before this call. */
  async publish(input: {
    projectId: string;
    userId: string;
    attemptId: string;
    revision: SourceRevision;
  }): Promise<{
    status: "published" | "superseded" | "unfinished" | "unknown";
    attempt: Attempt | null;
    cause?: unknown;
  }> {
    const encoded = await encodeSourceManifest(input.revision.manifest.entries);
    if (encoded.revision !== input.revision.revision)
      throw blocked("source_manifest_identity_mismatch");
    const fileCount = encoded.manifest.entries.length;
    const totalBytes = encoded.manifest.entries.reduce(
      (sum, entry) => sum + entry.size,
      0,
    );
    try {
      return await this.db.transaction(async (tx) => {
        const project = await this.authorized(
          tx,
          input.projectId,
          input.userId,
          true,
        );
        const [attempt] = await tx
          .select()
          .from(schema.sourceRevisions)
          .where(
            and(
              eq(schema.sourceRevisions.projectId, input.projectId),
              eq(schema.sourceRevisions.id, input.attemptId),
            ),
          )
          .limit(1);
        if (!attempt) return { status: "unfinished" as const, attempt: null };
        if (attempt.status === "ready") {
          if (attempt.manifestDigest !== encoded.revision)
            throw blocked("source_attempt_manifest_mismatch");
          return { status: "published" as const, attempt };
        }
        if (attempt.status === "superseded")
          return { status: "superseded" as const, attempt };
        if (attempt.manifestDigest === null)
          return { status: "unfinished" as const, attempt };
        if (
          attempt.manifestDigest !== encoded.revision ||
          attempt.fileCount !== fileCount ||
          attempt.totalBytes !== totalBytes
        )
          throw blocked("source_attempt_manifest_mismatch");
        if (
          project.activeSourceAttemptId !== attempt.id ||
          project.sourceWriterEpoch !== attempt.writerEpoch ||
          project.sourceSaveSequence !== attempt.sequence
        ) {
          const [superseded] = await tx
            .update(schema.sourceRevisions)
            .set({ status: "superseded" })
            .where(eq(schema.sourceRevisions.id, attempt.id))
            .returning();
          return {
            status: "superseded" as const,
            attempt: superseded ?? attempt,
          };
        }
        const [ready] = await tx
          .update(schema.sourceRevisions)
          .set({
            status: "ready",
            readyRevisionId: attempt.id,
            manifestDigest: encoded.revision,
            fileCount,
            totalBytes,
            readyAt: new Date(),
          })
          .where(eq(schema.sourceRevisions.id, attempt.id))
          .returning();
        if (!ready) throw blocked("source_publication_missing");
        await tx
          .update(schema.projects)
          .set({
            latestSavedSourceRevisionId: attempt.id,
            activeSourceAttemptId: null,
          })
          .where(eq(schema.projects.id, input.projectId));
        return { status: "published" as const, attempt: ready };
      });
    } catch (cause) {
      if (cause instanceof VibeEasyError) throw cause;
      let observed: Attempt | null;
      try {
        observed = await this.inspect(
          input.projectId,
          input.userId,
          input.attemptId,
        );
      } catch (inspection) {
        throw new AggregateError(
          [cause, inspection],
          "Source publication and inspection failed",
          { cause },
        );
      }
      if (observed?.status === "ready") {
        if (observed.manifestDigest !== encoded.revision)
          throw new AggregateError(
            [cause, blocked("source_attempt_manifest_mismatch")],
            "Source publication identity changed",
            { cause },
          );
        return { status: "published", attempt: observed, cause };
      }
      if (observed?.status === "superseded")
        return { status: "superseded", attempt: observed, cause };
      return { status: "unknown", attempt: observed, cause };
    }
  }

  /** Inspect a prior generation's exact manifest before assigning a successor epoch. */
  async reconcileHandoff(
    projectId: string,
    userId: string,
    inspectUploaded: (
      projectId: string,
      manifestDigest: string,
    ) => Promise<SourceRevision | null>,
    physicalLossConfirmed: boolean,
  ): Promise<{ writerEpoch: number; pendingWorkLost: boolean }> {
    const project = await this.authorized(this.db, projectId, userId, false);
    let pendingWorkLost = false;
    if (project.activeSourceAttemptId) {
      const attempt = await this.inspect(
        projectId,
        userId,
        project.activeSourceAttemptId,
      );
      if (attempt?.status !== "claimed")
        throw blocked("source_handoff_attempt_invalid");
      if (attempt.manifestDigest) {
        const uploaded = await inspectUploaded(
          projectId,
          attempt.manifestDigest,
        );
        if (uploaded) {
          if (uploaded.revision !== attempt.manifestDigest)
            throw blocked("source_handoff_manifest_mismatch");
          const result = await this.publish({
            projectId,
            userId,
            attemptId: attempt.id,
            revision: uploaded,
          });
          if (result.status !== "published")
            throw blocked("source_handoff_publication_unresolved");
        } else if (!physicalLossConfirmed) {
          throw blocked("source_handoff_upload_unknown");
        }
      } else if (!physicalLossConfirmed) {
        throw blocked("source_handoff_capture_unknown");
      }
      if (physicalLossConfirmed && !attempt.manifestDigest) {
        await this.abandon(projectId, userId, attempt.id);
        pendingWorkLost = true;
      } else if (physicalLossConfirmed && attempt.manifestDigest) {
        const settled = await this.inspect(projectId, userId, attempt.id);
        if (settled?.status === "claimed") {
          await this.abandon(projectId, userId, attempt.id);
          pendingWorkLost = true;
        }
      }
    }
    return {
      writerEpoch: await this.advanceWriterEpoch(projectId, userId),
      pendingWorkLost,
    };
  }

  /** Physical loss plus exact-object reconciliation is required before abandonment. */
  private async abandon(
    projectId: string,
    userId: string,
    attemptId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const project = await this.authorized(tx, projectId, userId, true);
      const [attempt] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, projectId),
            eq(schema.sourceRevisions.id, attemptId),
          ),
        )
        .limit(1);
      if (
        attempt?.status !== "claimed" ||
        project.activeSourceAttemptId !== attemptId
      )
        throw blocked("source_attempt_not_abandonable");
      await tx
        .update(schema.sourceRevisions)
        .set({ status: "superseded" })
        .where(eq(schema.sourceRevisions.id, attemptId));
      await tx
        .update(schema.projects)
        .set({ activeSourceAttemptId: null })
        .where(eq(schema.projects.id, projectId));
    });
  }

  /** Exact owned reader admission; caller releases temporary pins after its work settles. */
  async pin(
    projectId: string,
    userId: string,
    pinId: string,
    revisionId: string,
    purpose: PinPurpose,
  ) {
    return this.db.transaction(async (tx) => {
      await this.authorized(tx, projectId, userId, true);
      const [revision] = await tx
        .select()
        .from(schema.sourceRevisions)
        .where(
          and(
            eq(schema.sourceRevisions.projectId, projectId),
            eq(schema.sourceRevisions.id, revisionId),
            eq(schema.sourceRevisions.status, "ready"),
          ),
        )
        .limit(1);
      if (!revision) throw blocked("source_revision_not_ready");
      const [existing] = await tx
        .select()
        .from(schema.sourceRevisionPins)
        .where(eq(schema.sourceRevisionPins.id, pinId))
        .limit(1);
      if (existing) {
        if (
          existing.projectId !== projectId ||
          existing.revisionId !== revisionId ||
          existing.purpose !== purpose
        )
          throw blocked("source_pin_identity_mismatch");
        return existing;
      }
      const [pin] = await tx
        .insert(schema.sourceRevisionPins)
        .values({ id: pinId, projectId, revisionId, purpose })
        .returning();
      if (!pin) throw blocked("source_pin_missing");
      return pin;
    });
  }

  async releasePin(
    projectId: string,
    userId: string,
    pinId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.authorized(tx, projectId, userId, true);
      const [pin] = await tx
        .select()
        .from(schema.sourceRevisionPins)
        .where(
          and(
            eq(schema.sourceRevisionPins.projectId, projectId),
            eq(schema.sourceRevisionPins.id, pinId),
          ),
        )
        .limit(1);
      if (pin?.purpose === "checkpoint")
        throw blocked("source_checkpoint_pin_permanent");
      if (pin)
        await tx
          .delete(schema.sourceRevisionPins)
          .where(eq(schema.sourceRevisionPins.id, pinId));
    });
  }
}
