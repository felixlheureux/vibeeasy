import type { WorkspaceStatus } from "@vibeeasy/contracts";
import type { StatusTone } from "@vibeeasy/ui/status-badge";

type StatusPresentation = { readonly label: string; readonly tone: StatusTone };

export const projectLifecycleStates = {
  active: { label: "Active", tone: "success" },
  archived: { label: "Archived", tone: "neutral" },
} as const satisfies Readonly<
  Record<"active" | "archived", StatusPresentation>
>;

export const developmentStates = {
  ready: {
    label: "Ready",
    tone: "success",
    copy: "Your working app is ready. Open it to see your latest changes.",
  },
  cold: {
    label: "Asleep",
    tone: "neutral",
    copy: "Your working app is asleep. Ask your assistant to start it.",
  },
  stopped: {
    label: "Stopped",
    tone: "neutral",
    copy: "Your working app is stopped. Ask your assistant to start it.",
  },
  unknown: {
    label: "Unavailable",
    tone: "danger",
    copy: "Working app status is unavailable. Refresh or ask your assistant to inspect it.",
  },
} as const satisfies Readonly<
  Record<
    WorkspaceStatus | "unknown",
    StatusPresentation & { readonly copy: string }
  >
>;
