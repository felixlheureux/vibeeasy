import { ControlPanelAccountSchema } from "@vibeeasy/contracts";
import { getJson } from "@/lib/api/client";

export function readAccount(signal: AbortSignal) {
  return getJson("/api/account", ControlPanelAccountSchema, signal);
}
