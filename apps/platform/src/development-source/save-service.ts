import type { StagedSourceCapture } from "../sandbox/source-capture.js";
import type { SourceRevisionLedger } from "./ledger.js";
import type { SourceManifest } from "./manifest.js";
import {
  type R2SourceRevisionStore,
  SourceRevisionStoreError,
} from "./r2-store.js";

type Ledger = Pick<
  SourceRevisionLedger,
  | "saveState"
  | "advanceWriterEpoch"
  | "claim"
  | "inspect"
  | "stageManifest"
  | "publish"
  | "completeNoChange"
>;
type Store = Pick<R2SourceRevisionStore, "readManifest" | "ensureRevision">;

export interface SourceCaptureLane {
  inspectGeneration(deadlineMs: number): Promise<string | null>;
  captureSourceFiles(
    attempt: string,
    generation: string,
    deadlineMs: number,
    baseline: SourceManifest | null,
  ): Promise<StagedSourceCapture | null>;
  inspectSourceCaptureIfPresent(
    attempt: string,
    generation: string,
    deadlineMs: number,
  ): Promise<StagedSourceCapture | null>;
  openCapturedFile(
    capture: StagedSourceCapture,
    index: number,
    deadlineMs: number,
  ): Promise<Uint8Array>;
  releaseSourceCapture(
    attempt: string,
    generation: string,
    deadlineMs: number,
  ): Promise<void>;
}

export type SourceSaveResult =
  | {
      outcome: "saved" | "no_change";
      attemptId: string;
      revision: string;
      capturedGeneration: number;
      cleanupFailure?: unknown;
    }
  | {
      outcome: "pending";
      attemptId: string;
      reason: "compute_cold" | "another_attempt";
    }
  | {
      outcome: "failed" | "unknown";
      attemptId: string;
      phase: "claim" | "capture" | "upload" | "manifest" | "publication";
      cause: unknown;
    };
type SavePhase = Extract<
  SourceSaveResult,
  { outcome: "failed" | "unknown" }
>["phase"];

/** One bounded attempt. The caller owns durable scheduling and reuses attemptId after eviction. */
export class BackgroundSourceSaveService {
  constructor(
    private readonly ledger: Ledger,
    private readonly store: Store,
    private readonly capture: SourceCaptureLane,
    private readonly captureDeadlineMs: number,
  ) {}

  async save(input: {
    projectId: string;
    userId: string;
    attemptId: string;
    capturedGeneration: number;
  }): Promise<SourceSaveResult> {
    const { projectId, userId, attemptId, capturedGeneration } = input;
    let phase: SavePhase = "claim";
    let capture: StagedSourceCapture | null = null;
    let generation: string | null = null;
    try {
      const state = await this.ledger.saveState(projectId, userId);
      if (state.activeAttemptId && state.activeAttemptId !== attemptId)
        return { outcome: "pending", attemptId, reason: "another_attempt" };
      generation = await this.capture.inspectGeneration(this.captureDeadlineMs);
      if (!generation)
        return { outcome: "pending", attemptId, reason: "compute_cold" };
      const existing = state.activeAttemptId
        ? await this.ledger.inspect(projectId, userId, attemptId)
        : null;
      const writerEpoch =
        existing?.writerEpoch ??
        (await this.ledger.advanceWriterEpoch(projectId, userId));
      const generationNumber =
        existing?.capturedGeneration ?? capturedGeneration;
      const attempt = await this.ledger.claim({
        projectId,
        userId,
        attemptId,
        writerEpoch,
        capturedGeneration: generationNumber,
      });
      // A prior upload may have committed even though its response was lost.
      if (attempt.manifestDigest) {
        phase = "publication";
        const remote = await this.store.readManifest(
          projectId,
          attempt.manifestDigest,
        );
        if (remote) {
          const settled = await this.ledger.publish({
            projectId,
            userId,
            attemptId,
            revision: remote,
          });
          if (settled.status === "published") {
            const cleanupFailure = await this.release(attemptId, generation);
            return {
              outcome: "saved",
              attemptId,
              revision: remote.revision,
              capturedGeneration: generationNumber,
              ...(cleanupFailure ? { cleanupFailure } : {}),
            };
          }
          if (settled.status === "unknown")
            return {
              outcome: "unknown",
              attemptId,
              phase,
              cause: settled.cause,
            };
          return {
            outcome: "unknown",
            attemptId,
            phase,
            cause: new Error(`source_publication_${settled.status}`),
          };
        }
      }
      phase = "capture";
      const baseline = state.savedRevision
        ? await this.store.readManifest(projectId, state.savedRevision)
        : null;
      if (state.savedRevision && !baseline)
        throw new Error("source_saved_manifest_missing");
      capture = existing
        ? await this.capture.inspectSourceCaptureIfPresent(
            attemptId,
            generation,
            this.captureDeadlineMs,
          )
        : null;
      if (!capture && attempt.manifestDigest)
        return {
          outcome: "unknown",
          attemptId,
          phase,
          cause: new Error("source_staged_capture_missing"),
        };
      capture ??= await this.capture.captureSourceFiles(
        attemptId,
        generation,
        this.captureDeadlineMs,
        baseline?.manifest ?? null,
      );
      if (!capture)
        return {
          outcome: "unknown",
          attemptId,
          phase,
          cause: new Error("source_compute_lost_after_claim"),
        };
      if (capture.attempt !== attemptId || capture.generation !== generation)
        throw new Error("source_capture_identity_mismatch");
      if (capture.revision === state.savedRevision) {
        phase = "publication";
        await this.ledger.completeNoChange(
          projectId,
          userId,
          attemptId,
          capture.revision,
        );
        const cleanupFailure = await this.release(attemptId, generation);
        return {
          outcome: "no_change",
          attemptId,
          revision: capture.revision,
          capturedGeneration: generationNumber,
          ...(cleanupFailure ? { cleanupFailure } : {}),
        };
      }
      phase = "manifest";
      await this.ledger.stageManifest({
        projectId,
        userId,
        attemptId,
        manifest: capture.manifest,
      });
      phase = "upload";
      const stagedCapture = capture;
      const indices = new Map(
        capture.manifest.entries.map((entry, index) => [entry.path, index]),
      );
      const staged = new Set(capture.stagedIndices);
      const revision = await this.store.ensureRevision(
        projectId,
        capture.manifest.entries,
        async (entry) => {
          const index = indices.get(entry.path);
          if (index === undefined || !staged.has(index))
            throw new Error("source_staged_file_missing");
          const bytes = await this.capture.openCapturedFile(
            stagedCapture,
            index,
            this.captureDeadlineMs,
          );
          return new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(bytes);
              controller.close();
            },
          });
        },
        state.savedRevision ?? undefined,
      );
      phase = "publication";
      const settled = await this.ledger.publish({
        projectId,
        userId,
        attemptId,
        revision,
      });
      if (settled.status === "unknown")
        return { outcome: "unknown", attemptId, phase, cause: settled.cause };
      if (settled.status !== "published")
        return {
          outcome: "unknown",
          attemptId,
          phase,
          cause: new Error(`source_publication_${settled.status}`),
        };
      const cleanupFailure = await this.release(attemptId, generation);
      return {
        outcome: "saved",
        attemptId,
        revision: revision.revision,
        capturedGeneration: generationNumber,
        ...(cleanupFailure ? { cleanupFailure } : {}),
      };
    } catch (cause) {
      if (
        cause instanceof SourceRevisionStoreError &&
        cause.phase.startsWith("manifest")
      )
        phase = "manifest";
      return {
        outcome: phase === "capture" ? "failed" : "unknown",
        attemptId,
        phase,
        cause,
      };
    }
  }

  private async release(
    attemptId: string,
    generation: string,
  ): Promise<unknown | null> {
    try {
      await this.capture.releaseSourceCapture(
        attemptId,
        generation,
        this.captureDeadlineMs,
      );
      return null;
    } catch (cause) {
      return cause;
    }
  }
}
