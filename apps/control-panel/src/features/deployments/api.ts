import {
  asProjectId,
  type DeploymentResource,
  DeploymentResourceSchema,
  DeploymentsListResultSchema,
  deploymentStepKeys,
  InspectDeploymentInputSchema,
  ListDeploymentsInputSchema,
  ProductionResourceSchema,
} from "@vibeeasy/contracts";
import { getJson } from "@/lib/api/client";

function belongsToProject(deployment: DeploymentResource, projectId: string) {
  return (
    deployment.project_id === projectId &&
    new Set(deployment.steps.map((step) => step.key)).size ===
      deploymentStepKeys.length
  );
}

export function readProduction(projectId: string, signal: AbortSignal) {
  const id = asProjectId(projectId);
  return getJson(
    `/api/projects/${id}/production`,
    ProductionResourceSchema.refine(
      (resource) =>
        resource.project_id === id &&
        [resource.current, resource.desired, resource.latest].every(
          (deployment) => !deployment || belongsToProject(deployment, id),
        ) &&
        (!resource.production_url ||
          (() => {
            const url = new URL(resource.production_url);
            return url.protocol === "https:" && !url.username && !url.password;
          })()),
    ),
    signal,
  );
}

export function readDeployments(
  projectId: string,
  cursor: string | undefined,
  signal: AbortSignal,
) {
  const input = ListDeploymentsInputSchema.parse({
    project_id: projectId,
    cursor,
  });
  const params = new URLSearchParams();
  if (input.cursor) params.set("cursor", input.cursor);
  return getJson(
    `/api/projects/${input.project_id}/deployments${params.size ? `?${params}` : ""}`,
    DeploymentsListResultSchema.refine((resource) =>
      resource.deployments.every((deployment) =>
        belongsToProject(deployment, input.project_id),
      ),
    ),
    signal,
  );
}

export function readDeployment(
  projectId: string,
  deploymentId: string,
  signal: AbortSignal,
) {
  const input = InspectDeploymentInputSchema.parse({
    project_id: projectId,
    deployment_id: deploymentId,
  });
  return getJson(
    `/api/projects/${input.project_id}/deployments/${input.deployment_id}`,
    DeploymentResourceSchema.refine(
      (resource) =>
        resource.id === input.deployment_id &&
        belongsToProject(resource, input.project_id),
    ),
    signal,
  );
}
