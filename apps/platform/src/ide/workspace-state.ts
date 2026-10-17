import {
  formatExecutionId,
  type WorkspaceState as PublicWorkspaceState,
  type WorkspaceEnsureResult,
  WorkspaceStateSchema,
} from "@vibeeasy/contracts";
import type { WorkspaceState } from "./runtime.js";

/** Map passive source/process evidence without provider calls or mutations. */
export function observeWorkspaceState(
  state: WorkspaceState,
  projectId: string,
): WorkspaceEnsureResult {
  return {
    workspace: { status: state.status },
    development_process: {
      status:
        state.dev_process ??
        (state.observation_failed
          ? "unknown"
          : typeof state.dev_process_id === "string"
            ? "running"
            : "not_running"),
      ...(state.dev_process_error ? { reason: state.dev_process_error } : {}),
    },
    ...(state.compute ? { compute: { status: state.compute } } : {}),
    ...(state.source
      ? {
          source: {
            status: state.source,
            ...(state.source_error ? { reason: state.source_error } : {}),
          },
        }
      : {}),
    ...(state.semantic_process
      ? {
          semantic_process: {
            status: state.semantic_process,
            ...(state.semantic_process_error
              ? { reason: state.semantic_process_error }
              : {}),
          },
        }
      : {}),
    ...(state.command
      ? {
          command: {
            ...state.command,
            ...(state.command.execution_id
              ? {
                  execution_id: formatExecutionId(
                    state.command.execution_id,
                    projectId,
                  ),
                }
              : {}),
            ...(state.command_error ? { reason: state.command_error } : {}),
          },
        }
      : {}),
    ...(state.last_execution
      ? {
          last_execution: {
            ...state.last_execution,
            execution_id: formatExecutionId(
              state.last_execution.execution_id,
              projectId,
            ),
          },
        }
      : {}),
    ...(state.observed_at !== undefined
      ? { observed_at: state.observed_at }
      : {}),
    ...(state.observation_error
      ? { observation_error: state.observation_error }
      : {}),
  };
}

/** Status requires every observation component; ensure has a smaller result. */
export function observeWorkspaceStatus(
  state: WorkspaceState,
  projectId: string,
): PublicWorkspaceState {
  return WorkspaceStateSchema.parse(observeWorkspaceState(state, projectId));
}
