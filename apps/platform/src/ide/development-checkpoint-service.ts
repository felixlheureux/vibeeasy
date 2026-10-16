import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { CheckpointDeployment } from "../deployments/intent.js";
import { SourceBackupOperationIdSchema } from "../development-source-backups/record.js";
import {
  type DevelopmentSourceBackupService,
  sourceBackupRecord,
} from "../development-source-backups/service.js";
import { enrichError, VibeEasyError } from "../errors.js";
import type {
  CheckpointSnapshotCapability,
  WorkspaceMutationAdmission,
} from "./admitted-operations.js";
import type { DevelopmentCheckpointLedger } from "./development-checkpoints.js";
import { OperationDeadline } from "./operation-deadline.js";
import type { WorkspaceRuntime, WorkspaceSourceRuntime } from "./runtime.js";
import type { WorkspaceSourceService } from "./workspace-source.js";

export type DevelopmentCheckpointReason = "manual" | "automatic";
export type CheckpointSourceCapability = {
  runtime: WorkspaceSourceRuntime;
  backups: Pick<DevelopmentSourceBackupService, "register" | "get" | "verify">;
};
export type CheckpointLedgerCapability = Pick<
  DevelopmentCheckpointLedger,
  | "stage"
  | "finalize"
  | "inspectStaged"
  | "inspectFinalized"
  | "inspectIntent"
  | "inspectDeployment"
>;

type CheckpointCompletion = {
  commit_sha: string;
  branch: string;
  deployment?: CheckpointDeployment;
};

/** Receipt inspection is business reconciliation, not mutation admission. */
async function inspectCommittedResponse<T>(
  run: () => Promise<T>,
  inspect?: () => Promise<{ value: T } | null>,
): Promise<T> {
  try {
    return await run();
  } catch (cause) {
    if (inspect) {
      let committed: { value: T } | null;
      try {
        committed = await inspect();
      } catch (inspection) {
        throw new AggregateError(
          [cause, inspection],
          "checkpoint_receipt_inspection_failed",
          { cause },
        );
      }
      if (committed) return committed.value;
    }
    throw cause;
  }
}

/** Internal application service. Trusted callers authorize/admit before creating DB-scoped capabilities. */
export class DevelopmentCheckpointService {
  constructor(
    private readonly runtime: Pick<
      WorkspaceRuntime,
      "prepareLocalCheckpoint" | "resumeAfterCheckpoint"
    >,
    private readonly admission: WorkspaceMutationAdmission,
    private readonly ledger: CheckpointLedgerCapability,
    private readonly sources: Pick<
      WorkspaceSourceService,
      "template" | "currentCheckpoint"
    >,
    private readonly snapshots?: CheckpointSnapshotCapability,
    private readonly sourceCapture?: CheckpointSourceCapability,
    private readonly runtimeConfig: Pick<
      RuntimeConfig,
      "operations"
    > = DEFAULT_RUNTIME_CONFIG,
    private readonly releaseHandoff?: (
      projectId: string,
      checkpointId: string,
    ) => Promise<boolean>,
    private readonly reportHandoffFailure?: (error: unknown) => void,
  ) {}

  private async releaseResult(projectId: string, checkpointId: string) {
    // Read durable product identity before delivery. A lost provider/receipt response
    // cannot require another DB read or turn the completed save into failure.
    const deployment = await this.ledger.inspectDeployment(
      projectId,
      checkpointId,
    );
    try {
      if (await this.releaseHandoff?.(projectId, checkpointId))
        return deployment
          ? { ...deployment, handoff: "accepted" as const }
          : undefined;
    } catch (error) {
      this.reportHandoffFailure?.(error);
    }
    return deployment;
  }

  checkpoint(input: {
    projectId: string;
    intentId: string;
    reason: DevelopmentCheckpointReason;
    userId?: string;
    message?: string;
    /** Trusted lifecycle continuation under this same control; true skips restart. */
    retireAfterVerified?: () => Promise<boolean>;
  }): Promise<CheckpointCompletion> {
    const { projectId, message } = input;
    const operationId = SourceBackupOperationIdSchema.parse(input.intentId);
    const deadline = new OperationDeadline(
      this.runtimeConfig.operations.checkpointTimeoutMs,
      Date.now(),
      this.runtimeConfig.operations,
    );
    // Capture keeps warm local source. Absent preparation resolves exact cold
    // recovery under this control before quiesced capture begins.
    return this.admission.withWorkspaceMutation(projectId, async (control) => {
      deadline.ensureHeadroom();
      if (!this.sourceCapture)
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("checkpoint_source_capability_missing"),
        });
      const requireSnapshots = () => {
        if (!this.snapshots)
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("checkpoint_snapshot_capability_missing"),
          });
        return this.snapshots;
      };
      const checkpointSource = this.sourceCapture;
      // Observe whole-intent truth before touching runtime or creating artifacts.
      const existing = await this.ledger.inspectIntent(projectId, operationId);
      if (existing?.checkpoint.status === "ready") {
        if (existing.checkpoint.reason !== input.reason)
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("checkpoint_reason_mismatch"),
          });
        control.recordFinalizedCheckpoint?.();
        try {
          await input.retireAfterVerified?.();
        } catch (cause) {
          throw new VibeEasyError("workspace.checkpoint_completion_unknown", {
            cause,
          });
        }
        const deployment =
          input.reason === "manual"
            ? await this.releaseResult(projectId, existing.checkpoint.id)
            : undefined;
        return {
          commit_sha: existing.commitSha,
          branch: "vibeeasy/dev",
          ...(deployment ? { deployment } : {}),
        };
      }
      if (existing && existing.checkpoint.reason !== input.reason)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("checkpoint_reason_mismatch"),
        });
      const source = await this.sources.template(projectId);
      const registered = await checkpointSource.backups.get(
        projectId,
        operationId,
      );
      const receipt = registered
        ? {
            status: "ready" as const,
            record: sourceBackupRecord(registered),
            commit_sha: registered.gitCommitSha,
          }
        : await checkpointSource.runtime.inspectSourceCapture(
            projectId,
            operationId,
          );
      if (receipt && receipt.status !== "ready")
        throw new VibeEasyError(
          receipt.status === "failed"
            ? "workspace.unavailable"
            : "workspace.outcome_unknown",
          {
            cause: new Error("checkpoint_capture_not_ready"),
          },
        );
      await control.advance();
      const prepared = await this.runtime.prepareLocalCheckpoint(
        projectId,
        source,
        message,
        deadline,
        async () => {
          // Cold recovery reads current pair truth under this same control. Warm
          // capture and staged-intent reconciliation keep their local source.
          const checkpoint = await this.sources.currentCheckpoint(projectId);
          return {
            ...source,
            template: {
              ...source.template,
              bootstrapAllowed: checkpoint === null,
            },
            ...(checkpoint ? { checkpoint } : {}),
          };
        },
      );
      if (typeof prepared.databaseUsed !== "boolean")
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("checkpoint_database_usage_unknown"),
        });
      if (prepared.databaseUsed && !source.databaseEnabled)
        throw new VibeEasyError("project.database_not_enabled");
      let failure: unknown;
      let result: CheckpointCompletion | undefined;
      let finalized = false;
      try {
        deadline.ensureHeadroom();

        let captureFailure: unknown;
        type Capture =
          | {
              status: "ready";
              record: import("../development-source-backups/record.js").SourceBackupRecord;
              commit_sha: string;
            }
          | { status: "failed" };
        const captured: Capture =
          receipt ??
          (await inspectCommittedResponse<Capture>(
            async () => {
              try {
                return {
                  status: "ready",
                  ...(await checkpointSource.runtime.captureSource(
                    projectId,
                    operationId,
                    message,
                    deadline,
                  )),
                };
              } catch (cause) {
                captureFailure = cause;
                throw cause instanceof VibeEasyError
                  ? cause
                  : new VibeEasyError("workspace.outcome_unknown", { cause });
              }
            },
            async () => {
              const receipt =
                await checkpointSource.runtime.inspectSourceCapture(
                  projectId,
                  operationId,
                );
              if (receipt?.status === "ready") return { value: receipt };
              if (receipt?.status === "failed")
                return { value: { status: "failed" } };
              return null;
            },
          ));
        if (captured.status === "failed")
          throw new VibeEasyError("workspace.unavailable", {
            cause: captureFailure ?? new Error("checkpoint_capture_failed"),
          });
        if (captured.commit_sha !== prepared.commitSha)
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("checkpoint_source_changed"),
          });
        deadline.ensureHeadroom();
        const backup =
          registered ??
          (await inspectCommittedResponse(
            async () => {
              try {
                return await checkpointSource.backups.register(
                  projectId,
                  operationId,
                  captured.commit_sha,
                  captured.record,
                  input.userId,
                );
              } catch (cause) {
                if (
                  cause instanceof VibeEasyError &&
                  (cause.code === "workspace.not_found" ||
                    cause.code === "project.not_found")
                )
                  throw cause;
                throw new VibeEasyError("workspace.outcome_unknown", {
                  cause,
                });
              }
            },
            async () => {
              const row = await checkpointSource.backups.get(
                projectId,
                operationId,
              );
              return row &&
                row.gitCommitSha === captured.commit_sha &&
                row.providerBackupId === captured.record.id &&
                row.sha256 === captured.record.sha256 &&
                row.sizeBytes === captured.record.size
                ? { value: row }
                : null;
            },
          ));
        await checkpointSource.backups.verify(
          projectId,
          backup.id,
          prepared.commitSha,
          deadline,
        );
        // The source detector ran under quiescence in preparation. Null is an
        // explicit source-only identity, never a fallback for a failed export.
        if (
          existing &&
          (existing.checkpoint.snapshotId !== null) !== prepared.databaseUsed
        )
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("checkpoint_database_identity_mismatch"),
          });
        const snapshotId = existing
          ? existing.checkpoint.snapshotId
          : prepared.databaseUsed
            ? (
                await inspectCommittedResponse(() =>
                  requireSnapshots().create(projectId, deadline),
                )
              ).id
            : null;
        deadline.ensureHeadroom();
        if (snapshotId !== null)
          await requireSnapshots().verify(projectId, snapshotId, deadline);
        deadline.ensureHeadroom();
        const staged =
          existing?.checkpoint ??
          (await inspectCommittedResponse(
            () =>
              this.ledger.stage(
                projectId,
                backup.id,
                snapshotId,
                input.reason,
                input.userId,
              ),
            () => this.ledger.inspectStaged(projectId, backup.id, snapshotId),
          ));
        await checkpointSource.backups.verify(
          projectId,
          backup.id,
          prepared.commitSha,
          deadline,
        );
        await checkpointSource.runtime.verifySource(
          projectId,
          prepared.commitSha,
          deadline,
        );
        deadline.ensureHeadroom();
        if (snapshotId !== null)
          await requireSnapshots().verify(projectId, snapshotId, deadline);
        const continuity =
          await checkpointSource.runtime.checkpointContinuityPosition(
            projectId,
            deadline,
          );
        try {
          deadline.ensureHeadroom();
          await inspectCommittedResponse(
            () => this.ledger.finalize(projectId, staged.id, input.userId),
            () => this.ledger.inspectFinalized(projectId, staged.id),
          );
          finalized = true;
          control.recordFinalizedCheckpoint?.();
          // This exact ready pair is saved even if coverage/cleanup is uncertain.
          // No ready-history replay can acknowledge newer runtime activity.
          try {
            if (
              !(await checkpointSource.runtime.coverCheckpointContinuity(
                projectId,
                continuity,
                {
                  checkpointId: staged.id,
                  backupId: captured.record.id,
                  commitSha: prepared.commitSha,
                  archiveSha256: captured.record.sha256,
                },
                deadline,
              ))
            )
              throw new Error("checkpoint_coverage_unconfirmed");
          } catch (cause) {
            throw new VibeEasyError("workspace.checkpoint_completion_unknown", {
              cause,
            });
          }
          const deployment =
            input.reason === "manual"
              ? await this.releaseResult(projectId, staged.id)
              : undefined;
          result = {
            ...(deployment ? { deployment } : {}),
            commit_sha: prepared.commitSha,
            branch: source.branch,
          };
        } catch (error) {
          throw finalized
            ? error instanceof VibeEasyError &&
              error.code === "workspace.checkpoint_completion_unknown"
              ? error
              : new VibeEasyError("workspace.checkpoint_completion_unknown", {
                  cause: error,
                })
            : error instanceof VibeEasyError
              ? error
              : new VibeEasyError("workspace.outcome_unknown", {
                  cause: error,
                });
        }
      } catch (error) {
        failure = error;
      }
      // Unknown preparation/capture/export may still own runtime work.
      if (
        failure instanceof VibeEasyError &&
        (failure.code === "workspace.outcome_unknown" ||
          failure.code === "workspace.source_continuity_unknown" ||
          failure.code === "workspace.checkpoint_completion_unknown" ||
          failure.code === "execution.outcome_unknown")
      )
        throw failure;
      // Retirement runs only after verified finalization, while controlled writers
      // remain quiesced and the original Project control still excludes IDE work.
      let retired = false;
      if (!failure && finalized) {
        try {
          retired = !!(await input.retireAfterVerified?.());
        } catch (cause) {
          // An uncertain retirement may still own compute: keep quiescence and
          // report the exact save as durable, without restarting or replaying it.
          throw new VibeEasyError("workspace.checkpoint_completion_unknown", {
            cause,
          });
        }
      }
      try {
        if (!retired)
          await this.runtime.resumeAfterCheckpoint(
            projectId,
            prepared.wasRunning,
            deadline,
            source,
          );
      } catch (error) {
        if (failure) {
          failure = new VibeEasyError(
            failure instanceof VibeEasyError
              ? failure.code
              : "internal.unexpected",
            {
              cause: new AggregateError(
                [
                  failure,
                  enrichError(error, { phase: "checkpoint.writer_resume" }),
                ],
                "Checkpoint and writer resume failed",
                { cause: failure },
              ),
            },
          );
        } else
          failure = new VibeEasyError(
            finalized
              ? "workspace.checkpoint_runtime_unavailable"
              : "workspace.unavailable",
            { cause: error },
          );
      }
      if (failure) throw failure;
      if (!result)
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error("checkpoint_result_missing"),
        });
      return result;
    });
  }
}
