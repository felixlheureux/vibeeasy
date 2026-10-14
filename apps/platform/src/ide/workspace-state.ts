import type { WorkspaceState as PublicWorkspaceState } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";
import type { WorkspaceState } from "./runtime.js";

/** Map passive source/process evidence without provider calls or mutations. */
export function observeWorkspaceState(
  state: WorkspaceState,
): PublicWorkspaceState {
  if (state.observation_failed)
    throw new VibeEasyError("workspace.unavailable", {
      cause: new Error("workspace_observation_incomplete"),
    });
  return {
    workspace: { status: state.status },
    development_process: {
      status:
        typeof state.dev_process_id === "string" ? "running" : "not_running",
    },
  };
}
