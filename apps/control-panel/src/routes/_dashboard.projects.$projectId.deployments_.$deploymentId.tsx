import { createFileRoute } from "@tanstack/react-router";
import { DeploymentIdSchema } from "@vibeeasy/contracts";
import { DeploymentDetail } from "@/features/deployments/components/deployment-detail";
export const Route = createFileRoute(
  "/_dashboard/projects/$projectId/deployments_/$deploymentId",
)({
  params: {
    parse: (params) => {
      DeploymentIdSchema.parse(params.deploymentId);
      return params;
    },
  },
  component: function Detail() {
    const { projectId, deploymentId } = Route.useParams();
    return (
      <DeploymentDetail projectId={projectId} deploymentId={deploymentId} />
    );
  },
});
