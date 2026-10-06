import type {
  DeploymentResource,
  PublicDeploymentStatus,
} from "@vibeeasy/contracts";
import type { StatusTone } from "@/components/ui/status-badge";

type Presentation = { readonly label: string; readonly tone: StatusTone };
export const releaseStates = {
  queued: { label: "Queued", tone: "neutral" },
  running: { label: "Releasing", tone: "information" },
  succeeded: { label: "Succeeded", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  superseded: { label: "Superseded", tone: "neutral" },
  cancel_requested: { label: "Cancellation requested", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  reconciling: { label: "Confirming outcome", tone: "warning" },
} as const satisfies Readonly<Record<PublicDeploymentStatus, Presentation>>;
export const stepStates = {
  pending: { label: "Pending", tone: "neutral" },
  running: { label: "Running", tone: "information" },
  succeeded: { label: "Succeeded", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  reconciling: { label: "Confirming outcome", tone: "warning" },
  skipped: { label: "Skipped", tone: "neutral" },
} as const satisfies Readonly<
  Record<DeploymentResource["steps"][number]["status"], Presentation>
>;
export const stepLabels = {
  build: "Build application",
  database: "Prepare database",
  migrate: "Apply migrations",
  publish: "Publish application",
  health: "Check application health",
  activate: "Activate production",
} as const satisfies Readonly<
  Record<DeploymentResource["steps"][number]["key"], string>
>;
