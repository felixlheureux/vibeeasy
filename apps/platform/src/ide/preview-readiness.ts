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
    state.status === "ready" && typeof state.dev_process_id === "string";
  const development_process = {
    status: running ? ("running" as const) : ("not_running" as const),
  };
  let preview: PreviewReadiness;
  if (state.status !== "ready") {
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
  return { workspace: { status: state.status }, development_process, preview };
}
