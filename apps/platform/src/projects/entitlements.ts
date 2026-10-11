import type {
  ProjectInclusion,
  WorkspaceInternalId,
} from "@vibeeasy/contracts";
import type { Database } from "@vibeeasy/db";
import { VibeEasyError } from "../errors.js";

export type ProjectPolicyDatabase =
  | Database
  | Parameters<Parameters<Database["transaction"]>[0]>[0];

export type { ProjectInclusion } from "@vibeeasy/contracts";

/** Internal authorization facts, never client plan labels or billing approval. */
export interface ProjectEntitlements {
  readonly starters: Readonly<Partial<Record<string, ProjectInclusion>>>;
  readonly database: ProjectInclusion;
  readonly accounts: ProjectInclusion;
}

/**
 * Read current server-owned rights from the supplied PostgreSQL scope. Mutation
 * callers hold the Workspace lock; future policy writers must use that lock too.
 * No provider/network calls or cached catalog decisions belong in this seam.
 */
export type ResolveProjectEntitlements = (
  db: ProjectPolicyDatabase,
  workspaceId: WorkspaceInternalId,
) => Promise<ProjectEntitlements>;

const INCLUDED_BETA_ENTITLEMENTS: ProjectEntitlements = Object.freeze({
  starters: Object.freeze({
    app: "included",
    basic: "included",
    website: "included",
    game: "included",
  }),
  database: "included",
  accounts: "included",
});

// Publication/support and quota remain separate checks in ProjectsService.
// Unrecognized future starters have no implicit entitlement.
export const resolveIncludedBetaEntitlements: ResolveProjectEntitlements =
  async () => INCLUDED_BETA_ENTITLEMENTS;

export function requireProjectInclusion(
  inclusion: ProjectInclusion | undefined,
): void {
  if (inclusion === "included") return;
  throw new VibeEasyError(
    inclusion === "not_included"
      ? "project.entitlement_required"
      : "project.entitlement_unknown",
  );
}
