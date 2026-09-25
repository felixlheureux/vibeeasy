import { parseId } from "./ids.js";

/** Canonical user Worker script name shared by deployment and dispatch. */
export function productionScriptName(projectPublicId: string): string {
  parseId("project", projectPublicId);
  return `project-${projectPublicId.slice(4)}`;
}

export function projectIdFromProductionHost(
  hostname: string,
  appsDomain: string,
): string | null {
  const suffix = `.${appsDomain.toLowerCase()}`;
  const host = hostname.toLowerCase();
  if (!host.endsWith(suffix)) return null;
  const projectPublicId = host.slice(0, -suffix.length);
  try {
    productionScriptName(projectPublicId);
    return projectPublicId;
  } catch {
    return null;
  }
}
