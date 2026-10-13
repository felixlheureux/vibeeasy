import type {
  PreviewReadiness,
  WorkspaceState as PublicWorkspaceState,
} from "@vibeeasy/contracts";
import type { WorkspaceState } from "./runtime.js";

export interface PreviewReadinessObserver {
  observe(previewUrl: string): Promise<PreviewReadiness>;
}

/** A point-in-time observation, never preparation or a promise of future health. */
export async function observeDevelopmentReadiness(
  state: WorkspaceState,
  probe: () => Promise<PreviewReadiness | undefined> | undefined,
): Promise<PublicWorkspaceState> {
  const running =
    !state.observation_failed && typeof state.dev_process_id === "string";
  const development_process = {
    status: state.observation_failed
      ? ("unknown" as const)
      : running
        ? ("running" as const)
        : ("not_running" as const),
  };
  let preview: PreviewReadiness;
  if (state.observation_failed) {
    preview = { status: "unknown", reason: "observation_failed" };
  } else if (state.status !== "ready") {
    preview = { status: "unavailable", reason: "workspace_not_ready" };
  } else if (!running) {
    preview = {
      status: "unavailable",
      reason: "development_process_not_running",
    };
  } else {
    try {
      preview = (await probe()) ?? {
        status: "unknown",
        reason: "observation_failed",
      };
    } catch {
      preview = { status: "unknown", reason: "observation_failed" };
    }
  }
  const preview_start = state.observation_failed
    ? { status: "unknown" as const, reason: "observation_failed" as const }
    : state.status === "ready"
      ? { status: "available" as const, reason: "none" as const }
      : {
          status: "unavailable" as const,
          reason: "workspace_not_ready" as const,
        };
  return {
    workspace: { status: state.status },
    development_process,
    preview,
    preview_start,
  };
}
