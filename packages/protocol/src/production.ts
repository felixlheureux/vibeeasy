import { parseId } from "./ids.js";

/** Canonical user Worker script name shared by deployment and dispatch. */
export function productionScriptName(appPublicId: string): string {
  parseId("app", appPublicId);
  return `app-${appPublicId.slice(4)}`;
}

export function appIdFromProductionHost(
  hostname: string,
  appsDomain: string,
): string | null {
  const suffix = `.${appsDomain.toLowerCase()}`;
  const host = hostname.toLowerCase();
  if (!host.endsWith(suffix)) return null;
  const appPublicId = host.slice(0, -suffix.length);
  try {
    productionScriptName(appPublicId);
    return appPublicId;
  } catch {
    return null;
  }
}
