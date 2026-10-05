import { z } from "zod";

export const deploymentStatuses = [
  "queued",
  "building",
  "deploying",
  "succeeded",
  "failed",
  "cancelled",
  "superseded",
] as const;
export const DeploymentStatusSchema = z.enum(deploymentStatuses);

/** An immutable, durable source selection for production deployment. */
export interface SourceRevision {
  project_id: string;
  source_sha: string;
}

export function isSourceSha(value: string): boolean {
  return /^[0-9a-f]{40}$/.test(value);
}
