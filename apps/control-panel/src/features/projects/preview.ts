import { buildPreviewHost } from "@vibeeasy/contracts";
import { ContractFailure } from "@/lib/api/client";
import { previewCoordinates } from "@/lib/env";

/** Validate only the navigation envelope; never decode or rewrite the signed token. */
export function previewNavigationUrl(raw: string, projectId: string): string {
  try {
    const prefix = previewCoordinates.prefix;
    if (prefix !== "prj-" && prefix !== "project-") throw new ContractFailure();
    const url = new URL(raw);
    const host = buildPreviewHost(
      projectId,
      previewCoordinates.baseHost,
      prefix,
    );
    if (
      url.protocol !== "https:" ||
      url.hostname !== host ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/s\/[A-Za-z0-9_.-]+$/.test(url.pathname) ||
      raw !== url.href
    )
      throw new ContractFailure();
    return raw;
  } catch {
    throw new ContractFailure();
  }
}
