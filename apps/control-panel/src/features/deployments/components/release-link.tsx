import { Link } from "@tanstack/react-router";
import type { DeploymentResource } from "@vibeeasy/contracts";
export function ReleaseLink({
  deployment,
}: {
  deployment: DeploymentResource;
}) {
  return (
    <Link
      to="/projects/$projectId/deployments/$deploymentId"
      params={{ projectId: deployment.project_id, deploymentId: deployment.id }}
      className="break-all font-medium underline underline-offset-4 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
    >
      {deployment.id}
    </Link>
  );
}
