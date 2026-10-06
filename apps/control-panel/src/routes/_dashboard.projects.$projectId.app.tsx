import { createFileRoute } from "@tanstack/react-router";
import { WorkingApp } from "@/features/projects/components/working-app";
import { useAccountScope } from "@/lib/query/scope";

export const Route = createFileRoute("/_dashboard/projects/$projectId/app")({
  component: function FullSizeWorkingApp() {
    const { projectId } = Route.useParams();
    const scope = useAccountScope();
    return (
      <section aria-label="Your app" className="min-w-0 space-y-6">
        <h2 className="text-xl font-semibold">Your app</h2>
        <WorkingApp
          key={`${scope.accountScope}:${projectId}`}
          projectId={projectId}
          fullSize
        />
      </section>
    );
  },
});
