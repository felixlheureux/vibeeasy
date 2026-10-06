import type { ProjectId, ProjectInternalId } from "./ids.js";
import { parseProjectId } from "./ids.js";

export type PreviewHostPrefix = "project-" | "prj-";
const DEFAULT_PREVIEW_PREFIX: PreviewHostPrefix = "project-";
const PREVIEW_PAYLOAD_LENGTH = 26;
const MAX_DNS_LABEL_LENGTH = 63;
const MAX_DNS_HOSTNAME_LENGTH = 253;
const DNS_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export interface ParsedPreviewHost {
  projectId: ProjectId;
  projectInternalId: ProjectInternalId;
  hostname: string;
}

/**
 * Validates that a preview base host is a canonical, lowercase DNS domain.
 * Throws an Error if the base host violates DNS constraints or is non-canonical.
 */
export function validatePreviewBaseHost(baseHost: string): string {
  if (typeof baseHost !== "string" || !baseHost.trim()) {
    throw new Error("Preview base host must be a non-empty string");
  }

  const trimmed = baseHost.trim();
  if (trimmed !== baseHost) {
    throw new Error(
      "Preview base host must not contain leading or trailing whitespace",
    );
  }

  if (baseHost !== baseHost.toLowerCase()) {
    throw new Error("Preview base host must be lowercase ASCII");
  }

  if (
    baseHost.startsWith(".") ||
    baseHost.endsWith(".") ||
    baseHost.includes("..")
  ) {
    throw new Error(
      "Preview base host must not have leading, trailing, or consecutive dots",
    );
  }

  // Max preview label is "project-" (8) + payload (26) = 34 chars. Plus dot = 35 chars.
  const maxBaseLength =
    MAX_DNS_HOSTNAME_LENGTH -
    (DEFAULT_PREVIEW_PREFIX.length + PREVIEW_PAYLOAD_LENGTH + 1);
  if (baseHost.length > maxBaseLength) {
    throw new Error(
      `Preview base host is too long (maximum ${maxBaseLength} characters)`,
    );
  }

  const labels = baseHost.split(".");
  if (labels.length < 1) {
    throw new Error("Preview base host must have at least one DNS label");
  }

  for (const label of labels) {
    if (label.length === 0 || label.length > MAX_DNS_LABEL_LENGTH) {
      throw new Error(
        `Preview base host DNS label "${label}" length must be between 1 and ${MAX_DNS_LABEL_LENGTH} characters`,
      );
    }
    if (!DNS_LABEL_REGEX.test(label)) {
      throw new Error(
        `Preview base host DNS label "${label}" contains invalid characters`,
      );
    }
  }

  return baseHost;
}

/**
 * Constructs a canonical per-project preview hostname:
 * `<prefix><public-id-payload>.<preview-base-host>`
 */
export function buildPreviewHost(
  projectId: string,
  previewBaseHost: string,
  prefix: PreviewHostPrefix = DEFAULT_PREVIEW_PREFIX,
): string {
  if (prefix !== "project-" && prefix !== "prj-") {
    throw new Error("Invalid preview host prefix");
  }
  const canonicalBase = validatePreviewBaseHost(previewBaseHost);
  parseProjectId(projectId);

  const payload = projectId.slice(4); // strip "prj_"
  const label = `${prefix}${payload}`;

  if (label.length > MAX_DNS_LABEL_LENGTH) {
    throw new Error(
      `Preview project label exceeds ${MAX_DNS_LABEL_LENGTH} characters`,
    );
  }

  const hostname = `${label}.${canonicalBase}`;
  if (hostname.length > MAX_DNS_HOSTNAME_LENGTH) {
    throw new Error(
      `Preview hostname exceeds maximum length of ${MAX_DNS_HOSTNAME_LENGTH} characters`,
    );
  }

  return hostname;
}

/**
 * Parses a preview hostname against the configured preview base host.
 * Fails closed (returns null) for any malformed, uppercase, trailing-dot,
 * extra-label, wrong-base, or invalid-project-id variant.
 */
export function parsePreviewHost(
  hostname: string,
  previewBaseHost: string,
  prefix: PreviewHostPrefix = DEFAULT_PREVIEW_PREFIX,
): ParsedPreviewHost | null {
  if (prefix !== "project-" && prefix !== "prj-") return null;
  if (typeof hostname !== "string" || !hostname) {
    return null;
  }

  // Must be strictly lowercase ASCII
  if (hostname !== hostname.toLowerCase()) {
    return null;
  }

  // Reject trailing dot, leading dot, or consecutive dots
  if (
    hostname.endsWith(".") ||
    hostname.startsWith(".") ||
    hostname.includes("..")
  ) {
    return null;
  }

  if (hostname.length > MAX_DNS_HOSTNAME_LENGTH) {
    return null;
  }

  let canonicalBase: string;
  try {
    canonicalBase = validatePreviewBaseHost(previewBaseHost);
  } catch {
    return null;
  }

  const expectedSuffix = `.${canonicalBase}`;
  if (!hostname.endsWith(expectedSuffix)) {
    return null;
  }

  const label = hostname.slice(0, hostname.length - expectedSuffix.length);

  // Reject extra subdomain labels (e.g. sub.project-...)
  if (label.includes(".")) {
    return null;
  }

  if (!label.startsWith(prefix)) {
    return null;
  }

  const payload = label.slice(prefix.length);
  if (payload.length !== PREVIEW_PAYLOAD_LENGTH) {
    return null;
  }

  const projectId = `prj_${payload}` as ProjectId;
  let projectInternalId: ProjectInternalId;
  try {
    projectInternalId = parseProjectId(projectId);
  } catch {
    return null;
  }

  let canonicalHost: string;
  try {
    canonicalHost = buildPreviewHost(projectId, canonicalBase, prefix);
  } catch {
    return null;
  }

  if (hostname !== canonicalHost) {
    return null;
  }

  return {
    projectId,
    projectInternalId,
    hostname: canonicalHost,
  };
}
