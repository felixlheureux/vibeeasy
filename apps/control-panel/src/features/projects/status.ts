import type { StatusTone } from "@vibeeasy/ui/status-badge";

type StatusPresentation = { readonly label: string; readonly tone: StatusTone };

export const projectLifecycleStates = {
  active: { label: "Active", tone: "success" },
} as const satisfies Readonly<Record<"active", StatusPresentation>>;
