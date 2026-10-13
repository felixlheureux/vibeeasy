import type { WorkspaceState } from "@vibeeasy/contracts";

export type WorkingAppState =
  | "resting"
  | "starting"
  | "connecting"
  | "ready"
  | "unavailable";

/** Absence of the additive readiness fields never establishes availability. */
export function workingAppState(
  data: WorkspaceState | undefined,
): WorkingAppState {
  if (!data) return "starting";
  if (data.workspace.status !== "ready") return "resting";
  if (
    data.preview?.status === "unavailable" &&
    data.preview.reason === "application_unavailable"
  )
    return "unavailable";
  if (data.development_process?.status !== "running" || !data.preview)
    return "starting";
  return data.preview.status === "available" ? "ready" : "connecting";
}

/** Startup eligibility does not require an application process or HTTP response. */
export function previewStartState(data: WorkspaceState | undefined) {
  if (!data) return "checking";
  if (data.workspace.status !== "ready") return "resting";
  if (data.preview_start?.status === "available") return "available";
  if (data.preview_start?.status === "unknown") return "checking";
  return "unavailable";
}
