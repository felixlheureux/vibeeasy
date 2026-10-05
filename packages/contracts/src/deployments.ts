import { z } from "zod";

export const deploymentStatuses = [
  "queued",
  "building",
  "deploying",
  "succeeded",
  "failed",
  "cancelled",
  "superseded",
  "reconciling",
] as const;
export const DeploymentStatusSchema = z.enum(deploymentStatuses);
