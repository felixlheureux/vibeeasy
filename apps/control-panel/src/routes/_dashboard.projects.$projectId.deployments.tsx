import { createFileRoute } from "@tanstack/react-router";
import { DeploymentsPage } from "@/features/deployments/components/deployments-page";
export const Route = createFileRoute(
  "/_dashboard/projects/$projectId/deployments",
)({
  component: function History() {
    const { projectId } = Route.useParams();
    return <DeploymentsPage projectId={projectId} />;
  },
});
