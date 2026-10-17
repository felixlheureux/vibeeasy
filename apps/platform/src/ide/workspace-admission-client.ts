import { formatExecutionId } from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import { captureNativeOrigin } from "../sandbox/native-error.js";
import { ownershipLost, projectOperations } from "./project-operation.js";

/** One claim per submitted mutation. A lost claim response is inspected, never replayed. */
export async function withWorkspaceMutation<T>(
  sandbox: Env["PROJECT_SANDBOX"],
  projectId: string,
  action: (control: WorkspaceMutationControl) => Promise<T>,
  signal?: AbortSignal,
  kind: "exec" | "other" = "other",
  diagnosticEnvironment: Pick<
    Env,
    "VIBEEASY_ENVIRONMENT" | "VIBEEASY_RELEASE"
  > | null = null,
): Promise<T> {
  if (signal?.aborted)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("workspace_admission_cancelled"),
    });
  const fresh = () => sandbox.getByName(projectId);
  let admitted: Awaited<
    ReturnType<ReturnType<typeof fresh>["claimWorkspaceMutation"]>
  >;
  try {
    admitted = await fresh().claimWorkspaceMutation(kind);
  } catch (cause) {
    throw new VibeEasyError("workspace.outcome_unknown", { cause });
  }
  if (admitted.status === "busy")
    throw new VibeEasyError("workspace.mutation_busy", {
      details: {
        operation_id: admitted.owner.operationId,
        ...(admitted.owner.executionId
          ? {
              execution_id: formatExecutionId(
                admitted.owner.executionId,
                projectId,
              ),
            }
          : {}),
        retry_after_ms: 1_000,
      },
    });
  const { token, epoch } = admitted.owner;
  const controller = new AbortController();
  let checkpointSaved = false;
  let result!: T;
  let primary: unknown;
  let failed = false;
  const requireOwnership = () => {
    if (controller.signal.aborted) throw controller.signal.reason;
  };
  const requireGeneration = (generation: number | null) => {
    if (generation === null) throw ownershipLost();
    return generation;
  };
  try {
    result = await projectOperations.run(
      {
        projectId,
        token,
        signal: controller.signal,
      },
      () =>
        action({
          signal: controller.signal,
          current: async () => {
            requireOwnership();
            return requireGeneration(
              await fresh().currentSourceGeneration(token),
            );
          },
          advance: async () => {
            requireOwnership();
            return requireGeneration(
              await fresh().advanceSourceGeneration(token),
            );
          },
          recordFinalizedCheckpoint: () => {
            checkpointSaved = true;
          },
        }),
    );
  } catch (error) {
    primary = error;
    failed = true;
  }
  let completed = false;
  let releaseFailure: unknown;
  try {
    completed = await fresh().releaseWorkspaceMutation(token, epoch);
  } catch (error) {
    releaseFailure = error;
  }
  if (!completed) {
    try {
      completed = await fresh().inspectWorkspaceCompletion(token, epoch);
    } catch (error) {
      releaseFailure = releaseFailure
        ? new AggregateError(
            [releaseFailure, error],
            "workspace_release_inspection_failed",
            {
              cause: releaseFailure,
            },
          )
        : error;
    }
  }
  if (failed) {
    if (releaseFailure) {
      const combined = new AggregateError(
        [primary, releaseFailure],
        "workspace_mutation_failed",
        {
          cause: primary,
        },
      );
      if (primary instanceof VibeEasyError)
        Object.assign(combined, {
          code: primary.code,
          safeDetails: primary.safeDetails,
          definition: primary.definition,
        });
      throw combined;
    }
    throw primary;
  }
  const unknownExecution =
    typeof result === "object" &&
    result !== null &&
    "execution_outcome" in result &&
    result.execution_outcome === "unknown";
  if (!completed && !unknownExecution)
    throw new VibeEasyError(
      checkpointSaved
        ? "workspace.checkpoint_completion_unknown"
        : "workspace.outcome_unknown",
      {
        cause:
          releaseFailure ??
          new Error("workspace_mutation_completion_unconfirmed"),
      },
    );
  if (releaseFailure) {
    try {
      captureNativeOrigin(
        releaseFailure,
        diagnosticEnvironment ?? {},
        projectId,
        "workspace.mutation_release",
      );
    } catch (observation) {
      // A diagnostic sink must not turn a confirmed result into failure.
      console.error("workspace.release_diagnostic_failed", {
        project_id: projectId,
        failure_type:
          observation instanceof Error ? observation.name : "unknown",
      });
    }
  }
  return result;
}

export interface WorkspaceMutationControl {
  readonly signal: AbortSignal;
  current(): Promise<number>;
  advance(): Promise<number>;
  recordFinalizedCheckpoint?(): void;
}

export function createWorkspaceAdmission(
  sandbox: Env["PROJECT_SANDBOX"],
  signal?: AbortSignal,
  diagnosticEnvironment: Pick<
    Env,
    "VIBEEASY_ENVIRONMENT" | "VIBEEASY_RELEASE"
  > | null = null,
) {
  return {
    withWorkspaceMutation: <T>(
      projectId: string,
      action: (control: WorkspaceMutationControl) => Promise<T>,
      kind?: "exec" | "other",
    ) =>
      withWorkspaceMutation(
        sandbox,
        projectId,
        action,
        signal,
        kind,
        diagnosticEnvironment,
      ),
  };
}
