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
    copy: "Development workspace is ready. Open working app to see your latest changes.",
  },
  cold: {
    label: "Asleep",
    tone: "neutral",
    copy: "Development workspace is asleep. Ask your assistant to start development before opening a preview.",
  },
  stopped: {
    label: "Stopped",
    tone: "neutral",
    copy: "Development workspace is stopped. Ask your assistant to start development before opening a preview.",
  },
  unknown: {
    label: "Unavailable",
    tone: "danger",
    copy: "Development status is unavailable. Refresh or ask your assistant to inspect it.",
  },
} as const satisfies Readonly<
  Record<
    WorkspaceStatus | "unknown",
    StatusPresentation & { readonly copy: string }
  >
>;
