import { createFileRoute } from "@tanstack/react-router";
import { ProductionSummary } from "@/features/deployments/components/production-summary";
import { Development } from "@/features/projects/components/development";
import { useAccountScope } from "@/lib/query/scope";

export const Route = createFileRoute("/_dashboard/projects/$projectId/")({
  component: function Overview() {
    const { projectId } = Route.useParams();
    const scope = useAccountScope();
    return (
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Development
          key={`${scope.accountScope}:${projectId}`}
          projectId={projectId}
        />
        <ProductionSummary projectId={projectId} />
      </div>
    );
  },
});
