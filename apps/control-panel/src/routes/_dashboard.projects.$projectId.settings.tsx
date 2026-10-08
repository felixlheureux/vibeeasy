import { createFileRoute } from "@tanstack/react-router";
import { ProjectAccountsSettings } from "@/features/projects/components/accounts-settings";
import { ProjectDatabaseSettings } from "@/features/projects/components/database-settings";

export const Route = createFileRoute(
  "/_dashboard/projects/$projectId/settings",
)({
  component: function ProjectSettings() {
    const { projectId } = Route.useParams();
    return (
      <div key={projectId} className="space-y-8">
        <ProjectDatabaseSettings projectId={projectId} />
        <ProjectAccountsSettings projectId={projectId} />
      </div>
    );
  },
});
