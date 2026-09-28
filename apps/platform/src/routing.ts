import { type ParsedPreviewHost, parsePreviewHost } from "@vibeeasy/contracts";
import type { Env } from "./env.js";

export type HostClassification =
  | { kind: "control_plane" }
  | { kind: "preview_project"; project: ParsedPreviewHost }
  | { kind: "preview_shared" }
  | { kind: "unknown" };

/**
 * Checks whether a hostname matches the canonical control-plane host.
 * Trailing dots, uppercase, and non-canonical variants are rejected.
 * Localhost exceptions are strictly rejected in production environments.
 */
export function isControlPlaneHost(hostname: string, env?: Env): boolean {
  if (typeof hostname !== "string" || !hostname || hostname.endsWith(".")) {
    return false;
  }
  const normalized = hostname.toLowerCase();

  // 1. Explicit API_HOSTNAME configuration
  if (env?.API_HOSTNAME && normalized === env.API_HOSTNAME.toLowerCase()) {
    return true;
  }

  // 2. Canonical PLATFORM_URL configuration
  if (env?.PLATFORM_URL) {
    try {
      const platformHost = new URL(env.PLATFORM_URL).hostname.toLowerCase();
      if (normalized === platformHost) return true;
    } catch {
      // ignore malformed URL
    }
  }

  // 3. MCP_RESOURCE_URL configuration
  if (env?.MCP_RESOURCE_URL) {
    try {
      const mcpHost = new URL(env.MCP_RESOURCE_URL).hostname.toLowerCase();
      if (normalized === mcpHost) return true;
    } catch {
      // ignore malformed URL
    }
  }

  // 4. Paired API host from SANDBOX_HOSTNAME or PREVIEW_BASE_HOST
  const previewBase = env?.PREVIEW_BASE_HOST ?? env?.SANDBOX_HOSTNAME;
  if (previewBase) {
    const canonicalBase = previewBase.toLowerCase();
    if (canonicalBase.startsWith("sandbox.")) {
      const apiHost = `api.${canonicalBase.slice("sandbox.".length)}`;
      if (normalized === apiHost) return true;
    } else if (canonicalBase.startsWith("sandbox-dev.")) {
      const apiHost = `api-dev.${canonicalBase.slice("sandbox-dev.".length)}`;
      if (normalized === apiHost) return true;
    }
  }

  // 5. Localhost, loopback, and canonical test host only in non-production environments
  const isProduction = env?.VIBEEASY_ENVIRONMENT === "production";
  if (!isProduction) {
    if (
      normalized === "localhost" ||
      normalized === "127.0.0.1" ||
      normalized === "api.vibeeasy.dev"
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Classifies a request URL against trusted environment configuration.
 * Derived strictly from the canonical Request URL authority;
 * never trusts X-Forwarded-Host or other proxy headers.
 */
export function classifyRequestHost(url: URL, env?: Env): HostClassification {
  const hostname = url.hostname;
  if (!hostname || hostname.endsWith(".") || hostname.startsWith(".")) {
    return { kind: "unknown" };
  }
  const normalized = hostname.toLowerCase();

  // Check for canonical preview project host
  const previewBase = env?.PREVIEW_BASE_HOST ?? env?.SANDBOX_HOSTNAME;
  if (previewBase) {
    const project = parsePreviewHost(
      normalized,
      previewBase,
      env?.PREVIEW_HOST_PREFIX,
    );
    if (project) {
      return { kind: "preview_project", project };
    }
  }

  // Check for legacy/transitional shared preview host
  if (
    env?.SANDBOX_HOSTNAME &&
    normalized === env.SANDBOX_HOSTNAME.toLowerCase()
  ) {
    return { kind: "preview_shared" };
  }

  // Check for control-plane host
  if (isControlPlaneHost(normalized, env)) {
    return { kind: "control_plane" };
  }

  return { kind: "unknown" };
}
