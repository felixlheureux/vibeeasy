import { parseId } from "./ids.js";

/** Public generated-application address; never a provider candidate URL. */
export function productionApplicationUrl(
  projectId: string,
  appsDomain: string,
): string {
  parseId("project", projectId);
  const domain = appsDomain.toLowerCase();
  if (
    !domain ||
    `prj-${projectId.slice(4)}.${domain}`.length > 253 ||
    domain
      .split(".")
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
    throw new Error("production_domain_invalid");
  return `https://prj-${projectId.slice(4)}.${domain}`;
}

/** Immutable candidate identity shared only by production runtime boundaries. */
export function productionCandidateScriptName(
  projectId: string,
  deploymentId: string,
): string {
  parseId("project", projectId);
  parseId("deployment", deploymentId);
  return `p-${projectId.slice(4)}-d-${deploymentId.slice(4)}`;
}

export interface ProductionRoute {
  version: "1";
  project: string;
  deployment: string;
  script: string;
  fingerprint: string;
  generation: string;
}

export function productionRouteKey(projectId: string): string {
  parseId("project", projectId);
  return `projects/${projectId}`;
}

/** Strict tiny internal serving contract; never a public deployment DTO. */
export function parseProductionRoute(
  serialized: string,
  projectId: string,
): ProductionRoute {
  if (
    typeof serialized !== "string" ||
    new TextEncoder().encode(serialized).length > 512
  )
    throw new Error("production_route_invalid");
  const metadata: unknown = JSON.parse(serialized);
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    throw new Error("production_route_invalid");
  const value = metadata as Record<string, unknown>;
  if (
    typeof value.deployment !== "string" ||
    typeof value.fingerprint !== "string" ||
    typeof value.generation !== "string" ||
    Object.keys(value).length !== 6 ||
    value.version !== "1" ||
    value.project !== projectId ||
    !value.deployment ||
    value.script !==
      productionCandidateScriptName(projectId, value.deployment) ||
    !/^[0-9a-f]{64}$/.test(value.fingerprint ?? "") ||
    !/^[1-9][0-9]{0,15}$/.test(value.generation ?? "") ||
    !Number.isSafeInteger(Number(value.generation))
  )
    throw new Error("production_route_invalid");
  return {
    version: "1",
    project: projectId,
    deployment: value.deployment,
    script: value.script,
    fingerprint: value.fingerprint ?? "",
    generation: value.generation ?? "",
  };
}

/** Canonical bounded JSON for the internal KV serving projection. */
export function productionRouteBody(route: ProductionRoute): string {
  const value = parseProductionRoute(JSON.stringify(route), route.project);
  return JSON.stringify(value);
}

export function projectIdFromProductionHost(
  hostname: string,
  appsDomain: string,
): string | null {
  const suffix = `.${appsDomain.toLowerCase()}`;
  if (!hostname.endsWith(suffix)) return null;
  const label = hostname.slice(0, -suffix.length);
  if (!/^prj-[0-9a-hjkmnp-tv-z]{26}$/.test(label)) return null;
  const projectPublicId = `prj_${label.slice(4)}`;
  try {
    parseId("project", projectPublicId);
    return new URL(productionApplicationUrl(projectPublicId, appsDomain))
      .hostname === hostname
      ? projectPublicId
      : null;
  } catch {
    return null;
  }
}
