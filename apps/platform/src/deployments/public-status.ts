import type { PublicDeploymentStatus } from "@vibeeasy/contracts";
import type { schema } from "@vibeeasy/db";

/** One public vocabulary for checkpoint replay and deployment observation. */
export function publicDeploymentStatus(
  row: Pick<
    typeof schema.deployments.$inferSelect,
    "status" | "cancelRequestedAt"
  >,
): PublicDeploymentStatus {
  // Unknown effects take precedence over cooperative cancellation intent.
  if (row.status === "reconciling") return "reconciling";
  if (
    row.cancelRequestedAt &&
    ["queued", "building", "deploying"].includes(row.status)
  )
    return "cancel_requested";
  return row.status === "building" || row.status === "deploying"
    ? "running"
    : row.status;
}
